import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  ListFilter,
  Store,
  ChevronDown,
  Contact,
  PenTool,
  Sun,
  Moon,
  Check,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  ActiveTeamSession,
  AppUserProfileType,
  FeatureFlagsConfig,
  GarageWorkspace,
  SubscriptionPlan,
  SubscriptionPlanId,
  SystemThemeConfig,
  TeamPermissions,
} from '../types/garage';
import {
  DEFAULT_FEATURE_FLAGS,
  getPlanBadgeLabel,
  normalizeGarageBrandPaletteId,
  resolveBrandPalettes,
  resolveSystemThemeConfig,
} from '../utils/adminUtils';
import { getSystemThemeConfig } from '../services/adminService';
import { hasOpenGarageWorkspace } from '../utils/garageUtils';
import { DEFAULT_TEAM_PERMISSIONS, isEmployeeSession } from '../utils/teamAccess';
import { useI18n } from '../i18n/I18nContext';
import { ThemedSelect } from './ThemedSelect';
import { pickLocalized } from '../utils/i18nUtils';
import { resolveDisplayTab, type SettingsTab } from './Settings';
import { BrandLogo } from './BrandLogo';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import {
  isContactsActiveView,
  isDocsLegalActiveView,
  isGearMenuActiveView,
  resolveSidebarSectionVisibility,
  type ContactsNavTarget,
  type DocsLegalNavTarget,
} from '../utils/sidebarNavUtils';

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
  | 'admin';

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
  publicShowroomUrl?: string | null;
  onOpenPublicShowroom?: () => void;
  systemConfig?: SystemThemeConfig;
  selectedPaletteId?: string;
  onSelectPalette?: (paletteId: string, label: string) => void;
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
  publicShowroomUrl = null,
  onOpenPublicShowroom,
  systemConfig,
  selectedPaletteId,
  onSelectPalette,
}) => {
  const { lang, t, getTextStyle } = useI18n();
  const [desktopProfileOpen, setDesktopProfileOpen] = useState(false);
  const [mobileProfileOpen, setMobileProfileOpen] = useState(false);
  const [desktopGearOpen, setDesktopGearOpen] = useState(false);
  const [mobileGearOpen, setMobileGearOpen] = useState(false);
  const [desktopContactsOpen, setDesktopContactsOpen] = useState(() =>
    isContactsActiveView(activeView)
  );
  const [mobileContactsOpen, setMobileContactsOpen] = useState(() =>
    isContactsActiveView(activeView)
  );
  const [collapsedContactsPopover, setCollapsedContactsPopover] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [desktopDocsOpen, setDesktopDocsOpen] = useState(() => isDocsLegalActiveView(activeView));
  const [mobileDocsOpen, setMobileDocsOpen] = useState(() => isDocsLegalActiveView(activeView));
  const [collapsedDocsPopover, setCollapsedDocsPopover] = useState<{
    x: number;
    y: number;
  } | null>(null);
  const [hoveredTooltip, setHoveredTooltip] = useState<{
    label: string;
    x: number;
    y: number;
  } | null>(null);
  const desktopProfileRef = useRef<HTMLDivElement | null>(null);
  const mobileProfileRef = useRef<HTMLDivElement | null>(null);
  const desktopGearRef = useRef<HTMLDivElement | null>(null);
  const mobileGearRef = useRef<HTMLDivElement | null>(null);
  const collapsedContactsRef = useRef<HTMLDivElement | null>(null);
  const collapsedDocsRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isContactsActiveView(activeView)) {
      setDesktopContactsOpen(true);
      setMobileContactsOpen(true);
    }
    if (isDocsLegalActiveView(activeView)) {
      setDesktopDocsOpen(true);
      setMobileDocsOpen(true);
    }
  }, [activeView]);

  useEffect(() => {
    if (
      !isCollapsed ||
      desktopProfileOpen ||
      desktopGearOpen ||
      collapsedContactsPopover ||
      collapsedDocsPopover
    ) {
      setHoveredTooltip(null);
    }
    if (!isCollapsed) {
      setCollapsedContactsPopover(null);
      setCollapsedDocsPopover(null);
    }
  }, [
    isCollapsed,
    desktopProfileOpen,
    desktopGearOpen,
    collapsedContactsPopover,
    collapsedDocsPopover,
  ]);

  const showCollapsedTooltip = (
    e: React.MouseEvent<HTMLElement> | React.FocusEvent<HTMLElement>,
    label: string,
    collapsed: boolean
  ) => {
    if (
      !collapsed ||
      desktopProfileOpen ||
      desktopGearOpen ||
      collapsedContactsPopover ||
      collapsedDocsPopover
    ) {
      return;
    }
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

  const anyPopoverOpen =
    desktopProfileOpen ||
    mobileProfileOpen ||
    desktopGearOpen ||
    mobileGearOpen ||
    Boolean(collapsedContactsPopover) ||
    Boolean(collapsedDocsPopover);

  useBodyScrollLock(mobileOpen || anyPopoverOpen);

  const closeAllPopovers = () => {
    setDesktopProfileOpen(false);
    setMobileProfileOpen(false);
    setDesktopGearOpen(false);
    setMobileGearOpen(false);
    setCollapsedContactsPopover(null);
    setCollapsedDocsPopover(null);
  };

  useEffect(() => {
    if (!mobileOpen) {
      setMobileProfileOpen(false);
      setMobileGearOpen(false);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (mobileGearOpen) {
          setMobileGearOpen(false);
        } else if (mobileProfileOpen) {
          setMobileProfileOpen(false);
        } else {
          onCloseMobile();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, mobileProfileOpen, mobileGearOpen, onCloseMobile]);

  useEffect(() => {
    if (!anyPopoverOpen) return;
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeAllPopovers();
      }
    };
    document.addEventListener('keydown', handleEscape);
    return () => document.removeEventListener('keydown', handleEscape);
  }, [anyPopoverOpen]);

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

  const sectionVisibility = resolveSidebarSectionVisibility({
    hasOpenedGarage,
    featureFlags,
    isEmployee,
    isSuperAdmin,
    canSeeOwnerFinances,
    permissions: perms,
  });

  type NavItemEntry = {
    id: SidebarNavTarget;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    visible: boolean;
    badgeCount?: number;
    badgeText?: string;
    dividerBefore?: boolean;
  };

  const preContactsNavItems: NavItemEntry[] = [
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
  ];
  const visiblePreContactsNavItems = preContactsNavItems.filter((item) => item.visible);

  const postContactsNavItems: NavItemEntry[] = [
    {
      id: 'billing',
      label: t('navBilling'),
      icon: <Receipt className="w-4 h-4 shrink-0" />,
      active: activeView === 'billing',
      visible: hasOpenedGarage && perms.canCreateDocsAndWarranty,
    },
    {
      id: 'reminders',
      label: t('navReminders'),
      icon: <BellRing className="w-4 h-4 shrink-0" />,
      active: activeView === 'reminders',
      visible: hasOpenedGarage && perms.canUseChecklistAndReminders,
    },
  ];
  const visiblePostContactsNavItems = postContactsNavItems.filter((item) => item.visible);

  const contactsGroupLabel = pickLocalized(lang, {
    fr: 'Contacts',
    ru: 'Контакты',
    hy: 'Կոնտակտներ',
    ka: 'კონტაქტები',
  });

  const contactsSubItems: {
    id: ContactsNavTarget;
    label: string;
    icon: React.ReactNode;
    active: boolean;
  }[] = sectionVisibility.visibleContactsIds.map((id) => {
    if (id === 'clients') {
      return {
        id,
        label: t('navClients'),
        icon: <Users className="w-3.5 h-3.5 shrink-0" />,
        active: activeView === 'clients',
      };
    }
    return {
      id: 'suppliers',
      label: t('navSuppliers'),
      icon: <Handshake className="w-3.5 h-3.5 shrink-0" />,
      active: activeView === 'suppliers',
    };
  });

  const docsLegalLabel = pickLocalized(lang, {
    fr: 'Documents & Loi',
    ru: 'Документы и закон',
    hy: 'Փաստաթղթեր և օրենք',
    ka: 'დოკუმენტები და კანონი',
  });

  const docsLegalSubItems: {
    id: DocsLegalNavTarget;
    label: string;
    icon: React.ReactNode;
    active: boolean;
  }[] = sectionVisibility.visibleDocsLegalIds.map((id) => {
    if (id === 'documents') {
      return {
        id,
        label: t('navDocuments'),
        icon: <FileText className="w-3.5 h-3.5 shrink-0" />,
        active: activeView === 'documents',
      };
    }
    if (id === 'police_book') {
      return {
        id,
        label: t('navPoliceBook'),
        icon: <BookOpenCheck className="w-3.5 h-3.5 shrink-0" />,
        active: activeView === 'police_book',
      };
    }
    return {
      id: 'warranty',
      label: t('navWarranty'),
      icon: <Award className="w-3.5 h-3.5 shrink-0" />,
      active: activeView === 'warranty',
    };
  });

  const showroomNavLabel = pickLocalized(lang, {
    fr: 'Site Vitrine',
    ru: 'Сайт-витрина',
    hy: 'Ցուցափեղկ կայք',
    ka: 'ვიტრინა საიტი',
  });

  const openShowroomSiteLabel = pickLocalized(lang, {
    fr: 'Ouvrir le site vitrine',
    ru: 'Открыть витрину',
    hy: 'Բացել կայքը',
    ka: 'საიტის გახსნა',
  });

  const soldVehiclesNavItem = {
    id: 'sold_vehicles' as SidebarNavTarget,
    label: t('navSoldVehicles'),
    icon: <Archive className="w-4 h-4 shrink-0" />,
    active: activeView === 'sold_vehicles',
    visible: sectionVisibility.showSoldVehiclesItem,
    dividerBefore: true,
  };

  const hasAnyVisibleNavSection =
    visiblePreContactsNavItems.length > 0 ||
    sectionVisibility.showContactsGroup ||
    visiblePostContactsNavItems.length > 0 ||
    sectionVisibility.showDocsLegalGroup ||
    sectionVisibility.showShowroomItem ||
    soldVehiclesNavItem.visible;

  const handleItemClick = (target: SidebarNavTarget, isMobileDrawer: boolean) => {
    setCollapsedContactsPopover(null);
    setCollapsedDocsPopover(null);
    setDesktopGearOpen(false);
    setMobileGearOpen(false);
    if (
      (isEmployee && (target === 'settings' || target === 'admin')) ||
      (isEmployee && target === 'showroom' && !perms.canEditAndSellVehicles)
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
    const gearOpen = isMobileDrawer ? mobileGearOpen : desktopGearOpen;
    const setGearOpen = isMobileDrawer ? setMobileGearOpen : setDesktopGearOpen;
    const gearContainerRef = isMobileDrawer ? mobileGearRef : desktopGearRef;
    const contactsOpen = isMobileDrawer ? mobileContactsOpen : desktopContactsOpen;
    const setContactsOpen = isMobileDrawer ? setMobileContactsOpen : setDesktopContactsOpen;
    const docsOpen = isMobileDrawer ? mobileDocsOpen : desktopDocsOpen;
    const setDocsOpen = isMobileDrawer ? setMobileDocsOpen : setDesktopDocsOpen;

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
              fr: 'Marque & Documents',
              ru: 'Бренд и документы',
              hy: 'Բրենդ և փաստաթղթեր',
              ka: 'ბრենდი და დოკუმენტები',
            }),
            icon: <Palette className="w-4 h-4 shrink-0" />,
          },
          {
            id: 'stock_statuses',
            label: pickLocalized(lang, {
              fr: 'Statuts du stock',
              ru: 'Статусы склада',
              hy: 'Պահեստի կարգավիճակներ',
              ka: 'საწყობის სტატუსები',
            }),
            icon: <ListFilter className="w-4 h-4 shrink-0" />,
          },
          {
            id: 'documents_signature',
            label: pickLocalized(lang, {
              fr: 'Documents & Signature',
              ru: 'Документы и подпись',
              hy: 'Փաստաթղթեր և ստորագրություն',
              ka: 'დოკუმენტები და ხელმოწერა',
            }),
            icon: <PenTool className="w-4 h-4 shrink-0" />,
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

    const renderProfilePopover = (
      mode: 'collapsed' | 'expanded',
      anchorEl: HTMLDivElement | null
    ) => {
      if (typeof document === 'undefined') return null;
      const rect = anchorEl?.getBoundingClientRect();
      const posStyle: React.CSSProperties = rect
        ? mode === 'collapsed'
          ? {
              position: 'fixed',
              left: Math.min(rect.right + 12, window.innerWidth - 248),
              bottom: Math.max(8, window.innerHeight - rect.bottom),
            }
          : {
              position: 'fixed',
              left: Math.min(Math.max(8, rect.left), window.innerWidth - 248),
              bottom: Math.max(8, window.innerHeight - rect.top + 8),
            }
        : { position: 'fixed', left: 12, bottom: 64 };

      return createPortal(
        <div
          role="menu"
          data-testid={
            isMobileDrawer ? 'sidebar-mobile-profile-popover' : 'sidebar-profile-popover'
          }
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={posStyle}
          className="rounded-xl border border-[var(--border)]/60 bg-[var(--card)] text-[var(--foreground)] shadow-xl p-2 w-60 z-[9991]"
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

        {/* Theme & Interface Palette Switcher */}
        <div className="px-2 py-1.5 space-y-2 mb-0.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              {pickLocalized(lang, {
                fr: 'Thème',
                ru: 'Тема',
                hy: 'Թեմա',
                ka: 'თემა',
              })}
            </span>
            <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
              <button
                type="button"
                data-testid={
                  isMobileDrawer ? 'sidebar-mobile-theme-light-btn' : 'sidebar-theme-light-btn'
                }
                aria-label={pickLocalized(lang, {
                  fr: 'Clair',
                  ru: 'Светлая',
                  hy: 'Լուսավոր',
                  ka: 'ნათელი',
                })}
                title={pickLocalized(lang, {
                  fr: 'Clair',
                  ru: 'Светлая',
                  hy: 'Լուսավոր',
                  ka: 'ნათელი',
                })}
                onClick={() => onThemeChange('light')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                  theme === 'light'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <Sun className="w-3 h-3" />
              </button>
              <button
                type="button"
                data-testid={
                  isMobileDrawer ? 'sidebar-mobile-theme-dark-btn' : 'sidebar-theme-dark-btn'
                }
                aria-label={pickLocalized(lang, {
                  fr: 'Sombre',
                  ru: 'Тёмная',
                  hy: 'Մուգ',
                  ka: 'მუქი',
                })}
                title={pickLocalized(lang, {
                  fr: 'Sombre',
                  ru: 'Тёмная',
                  hy: 'Մուգ',
                  ka: 'მუქი',
                })}
                onClick={() => onThemeChange('dark')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-semibold transition cursor-pointer ${
                  theme === 'dark'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
                    : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }`}
              >
                <Moon className="w-3 h-3" />
              </button>
            </div>
          </div>

          {!isEmployee && onSelectPalette && (() => {
            const effectiveSystem = resolveSystemThemeConfig(
              systemConfig || getSystemThemeConfig()
            );
            const availablePalettes = resolveBrandPalettes(effectiveSystem.brandPalettes);
            const activePaletteId = normalizeGarageBrandPaletteId(
              selectedPaletteId,
              availablePalettes
            );
            const isDefault = !activePaletteId || activePaletteId === 'default';
            return (
              <div className="space-y-1">
                <span className="block text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  {pickLocalized(lang, {
                    fr: 'Palette',
                    ru: 'Палитра',
                    hy: 'Գունապնակ',
                    ka: 'პალიტრა',
                  })}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={
                      isMobileDrawer
                        ? 'sidebar-mobile-palette-default'
                        : 'sidebar-palette-default'
                    }
                    title={pickLocalized(lang, {
                      fr: 'Par défaut',
                      ru: 'По умолчанию',
                      hy: 'Լռելյայն',
                      ka: 'ნაგულისხმევი',
                    })}
                    onClick={() =>
                      onSelectPalette(
                        '',
                        pickLocalized(lang, {
                          fr: 'Par défaut',
                          ru: 'По умолчанию',
                          hy: 'Լռելյայն',
                          ka: 'ნაგულისხმევი',
                        })
                      )
                    }
                    className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition cursor-pointer ${
                      isDefault
                        ? 'border-[var(--primary)] scale-105'
                        : 'border-[var(--border)] opacity-80 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: effectiveSystem.primaryAccentColor }}
                  >
                    {isDefault && <Check className="w-3 h-3 text-white drop-shadow" />}
                  </button>
                  {availablePalettes.map((palette) => {
                    const isSelected = activePaletteId === palette.id;
                    const pLabel = pickLocalized(lang, {
                      fr: palette.nameFr,
                      ru: palette.nameRu,
                      hy: palette.nameHy,
                      ka: palette.nameKa,
                    });
                    return (
                      <button
                        key={palette.id}
                        type="button"
                        data-testid={
                          isMobileDrawer
                            ? `sidebar-mobile-palette-${palette.id}`
                            : `sidebar-palette-${palette.id}`
                        }
                        title={pLabel}
                        onClick={() => onSelectPalette(palette.id, pLabel)}
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center transition cursor-pointer ${
                          isSelected
                            ? 'border-[var(--foreground)] scale-105'
                            : 'border-[var(--border)] opacity-80 hover:opacity-100'
                        }`}
                        style={{
                          background: `linear-gradient(135deg, ${palette.lightPalette.primary} 50%, ${palette.darkPalette.sidebarBg} 50%)`,
                        }}
                      >
                        {isSelected && <Check className="w-3 h-3 text-white drop-shadow" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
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
      </div>,
        document.body
      );
    };

    const adminTabHref =
      typeof window !== 'undefined'
        ? `${window.location.origin}/?view=admin`
        : '/?view=admin';

    const renderGearPopover = (
      mode: 'collapsed' | 'expanded',
      anchorEl: HTMLDivElement | null
    ) => {
      if (typeof document === 'undefined') return null;
      const rect = anchorEl?.getBoundingClientRect();
      const posStyle: React.CSSProperties = rect
        ? mode === 'collapsed'
          ? {
              position: 'fixed',
              left: Math.min(rect.right + 12, window.innerWidth - 248),
              bottom: Math.max(8, window.innerHeight - rect.bottom),
            }
          : {
              position: 'fixed',
              left: Math.max(8, Math.min(rect.right - 240, window.innerWidth - 248)),
              bottom: Math.max(8, window.innerHeight - rect.top + 8),
            }
        : { position: 'fixed', left: 12, bottom: 64 };

      return createPortal(
        <div
          role="menu"
          data-testid={
            isMobileDrawer ? 'sidebar-mobile-gear-popover' : 'sidebar-gear-popover'
          }
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => e.stopPropagation()}
          style={posStyle}
          className="rounded-xl border border-[var(--ag-sidebar-border)] bg-[var(--ag-sidebar-bg)] text-[var(--ag-sidebar-text)] shadow-xl p-1.5 w-60 z-[9991] space-y-0.5"
        >
        {sectionVisibility.visibleGearMenuIds.includes('settings') && (
          <button
            type="button"
            role="menuitem"
            data-testid={
              isMobileDrawer ? 'sidebar-mobile-gear-settings-btn' : 'sidebar-gear-settings-btn'
            }
            onClick={() => {
              setGearOpen(false);
              handleItemClick('settings', isMobileDrawer);
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer text-left ${
              activeView === 'settings'
                ? 'bg-[var(--ag-sidebar-text)]/15 text-[var(--ag-sidebar-text)] font-bold'
                : 'text-[var(--ag-sidebar-text)]/85 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
            }`}
          >
            <Settings className="w-3.5 h-3.5 shrink-0 text-[var(--ag-sidebar-accent)]" />
            <span className="truncate flex-1">{t('navGarageSettings')}</span>
          </button>
        )}

        {sectionVisibility.visibleGearMenuIds.includes('exports') && (
          <button
            type="button"
            role="menuitem"
            data-testid={
              isMobileDrawer ? 'sidebar-mobile-gear-exports-btn' : 'sidebar-gear-exports-btn'
            }
            onClick={() => {
              setGearOpen(false);
              handleItemClick('exports', isMobileDrawer);
            }}
            className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer text-left ${
              activeView === 'exports'
                ? 'bg-[var(--ag-sidebar-text)]/15 text-[var(--ag-sidebar-text)] font-bold'
                : 'text-[var(--ag-sidebar-text)]/85 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
            }`}
          >
            <DatabaseBackup className="w-3.5 h-3.5 shrink-0 text-[var(--ag-sidebar-accent)]" />
            <span className="truncate flex-1">{t('navExportsBackup')}</span>
          </button>
        )}

        {sectionVisibility.visibleGearMenuIds.includes('admin') && (
          <>
            {sectionVisibility.visibleGearMenuIds.length > 1 && (
              <div className="border-t border-[var(--ag-sidebar-border)] my-1" />
            )}
            <a
              href={adminTabHref}
              target="_blank"
              rel="noopener noreferrer"
              role="menuitem"
              data-testid={
                isMobileDrawer ? 'sidebar-mobile-gear-admin-btn' : 'sidebar-gear-admin-btn'
              }
              onClick={() => {
                setGearOpen(false);
                hideCollapsedTooltip();
                if (isMobileDrawer) onCloseMobile();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold text-[var(--ag-sidebar-accent)] hover:bg-[var(--ag-sidebar-text)]/10 transition"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1 text-left">{t('navSuperAdmin')}</span>
              <ExternalLink className="w-3.5 h-3.5 opacity-60 shrink-0" aria-hidden="true" />
            </a>
          </>
        )}
        </div>,
        document.body
      );
    };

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
            {!collapsed && hasAnyVisibleNavSection && (
              <div className="px-2 pr-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ag-sidebar-text)]/60">
                {t('navSectionLabel')}
              </div>
            )}

            {visiblePreContactsNavItems.map((item) => {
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
                <button
                  key={item.id}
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
                </button>
              );
            })}

            {/* Contacts Dropdown Group (Clients, Suppliers & Purchases) */}
            {sectionVisibility.showContactsGroup && (
              collapsed ? (
                <button
                  type="button"
                  data-testid="sidebar-collapsed-contacts-trigger"
                  onClick={(e) => {
                    hideCollapsedTooltip();
                    setDesktopProfileOpen(false);
                    setDesktopGearOpen(false);
                    setCollapsedDocsPopover(null);
                    const rect = e.currentTarget.getBoundingClientRect();
                    setCollapsedContactsPopover((prev) =>
                      prev ? null : { x: rect.right + 12, y: rect.top }
                    );
                  }}
                  onMouseEnter={(e) => showCollapsedTooltip(e, contactsGroupLabel, collapsed)}
                  onMouseLeave={hideCollapsedTooltip}
                  onFocus={(e) => showCollapsedTooltip(e, contactsGroupLabel, collapsed)}
                  onBlur={hideCollapsedTooltip}
                  aria-haspopup="menu"
                  aria-expanded={Boolean(collapsedContactsPopover)}
                  aria-label={contactsGroupLabel}
                  className={
                    isContactsActiveView(activeView)
                      ? 'ag-sidebar-tab-active relative z-10 w-full h-10 rounded-l-2xl rounded-r-none flex items-center justify-center shrink-0 transition-colors cursor-pointer'
                      : `relative mx-auto w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                  }
                >
                  <Contact className="w-4 h-4 shrink-0" />
                </button>
              ) : (
                <div className="space-y-0.5">
                  <button
                    type="button"
                    data-testid={
                      isMobileDrawer
                        ? 'sidebar-mobile-nav-contacts'
                        : 'sidebar-nav-contacts'
                    }
                    aria-expanded={contactsOpen}
                    onClick={() => setContactsOpen((prev) => !prev)}
                    className={
                      isContactsActiveView(activeView) && !contactsOpen
                        ? isMobileDrawer
                          ? 'w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg:first-child]:text-[var(--primary)] transition-colors cursor-pointer'
                          : 'ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-3 pr-4 py-2 text-xs font-bold transition-colors cursor-pointer'
                        : isMobileDrawer
                        ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            isContactsActiveView(activeView)
                              ? 'bg-[var(--ag-sidebar-text)]/10 text-[var(--ag-sidebar-text)] font-bold'
                              : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                          }`
                        : `w-[calc(100%-0.75rem)] flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            isContactsActiveView(activeView)
                              ? 'bg-[var(--ag-sidebar-text)]/10 text-[var(--ag-sidebar-text)] font-bold'
                              : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                          }`
                    }
                  >
                    <Contact className="w-4 h-4 shrink-0" />
                    <span className="truncate flex-1 text-left">{contactsGroupLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform duration-150 ${
                        contactsOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {contactsOpen && (
                    <div
                      role="group"
                      aria-label={contactsGroupLabel}
                      data-testid={
                        isMobileDrawer
                          ? 'sidebar-mobile-contacts-menu'
                          : 'sidebar-contacts-menu'
                      }
                      className="ml-3.5 pl-2.5 border-l border-[var(--ag-sidebar-text)]/15 space-y-0.5 py-0.5"
                    >
                      {contactsSubItems.map((subItem) => {
                        const subBtnClass = isMobileDrawer
                          ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              subItem.active
                                ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg]:text-[var(--primary)]'
                                : 'text-[var(--ag-sidebar-text)]/75 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                            }`
                          : subItem.active
                          ? 'ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-2.5 pr-4 py-1.5 text-xs font-bold transition-colors cursor-pointer'
                          : 'w-[calc(100%-0.75rem)] flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/75 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10';

                        return (
                          <button
                            key={subItem.id}
                            type="button"
                            data-testid={
                              isMobileDrawer
                                ? `sidebar-mobile-nav-${subItem.id}`
                                : `sidebar-nav-${subItem.id}`
                            }
                            onClick={() => handleItemClick(subItem.id, isMobileDrawer)}
                            className={subBtnClass}
                          >
                            {subItem.icon}
                            <span className="truncate flex-1 text-left">{subItem.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )
            )}

            {visiblePostContactsNavItems.map((item) => {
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
                <button
                  key={item.id}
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
                </button>
              );
            })}

            {/* Documents & Law Dropdown Group (Documents, Police Book, Warranty) */}
            {sectionVisibility.showDocsLegalGroup && (
              collapsed ? (
                <button
                  type="button"
                  data-testid="sidebar-collapsed-docs-trigger"
                  onClick={(e) => {
                    hideCollapsedTooltip();
                    setDesktopProfileOpen(false);
                    setDesktopGearOpen(false);
                    setCollapsedContactsPopover(null);
                    const rect = e.currentTarget.getBoundingClientRect();
                    setCollapsedDocsPopover((prev) =>
                      prev ? null : { x: rect.right + 12, y: rect.top }
                    );
                  }}
                  onMouseEnter={(e) => showCollapsedTooltip(e, docsLegalLabel, collapsed)}
                  onMouseLeave={hideCollapsedTooltip}
                  onFocus={(e) => showCollapsedTooltip(e, docsLegalLabel, collapsed)}
                  onBlur={hideCollapsedTooltip}
                  aria-haspopup="menu"
                  aria-expanded={Boolean(collapsedDocsPopover)}
                  aria-label={docsLegalLabel}
                  className={
                    isDocsLegalActiveView(activeView)
                      ? 'ag-sidebar-tab-active relative z-10 w-full h-10 rounded-l-2xl rounded-r-none flex items-center justify-center shrink-0 transition-colors cursor-pointer'
                      : `relative mx-auto w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                  }
                >
                  <FileText className="w-4 h-4 shrink-0" />
                </button>
              ) : (
                <div className="space-y-0.5">
                  <button
                    type="button"
                    data-testid={
                      isMobileDrawer
                        ? 'sidebar-mobile-nav-documents_legal'
                        : 'sidebar-nav-documents_legal'
                    }
                    aria-expanded={docsOpen}
                    onClick={() => setDocsOpen((prev) => !prev)}
                    className={
                      isDocsLegalActiveView(activeView) && !docsOpen
                        ? isMobileDrawer
                          ? 'w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg:first-child]:text-[var(--primary)] transition-colors cursor-pointer'
                          : 'ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-3 pr-4 py-2 text-xs font-bold transition-colors cursor-pointer'
                        : isMobileDrawer
                        ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            isDocsLegalActiveView(activeView)
                              ? 'bg-[var(--ag-sidebar-text)]/10 text-[var(--ag-sidebar-text)] font-bold'
                              : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                          }`
                        : `w-[calc(100%-0.75rem)] flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            isDocsLegalActiveView(activeView)
                              ? 'bg-[var(--ag-sidebar-text)]/10 text-[var(--ag-sidebar-text)] font-bold'
                              : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                          }`
                    }
                  >
                    <FileText className="w-4 h-4 shrink-0" />
                    <span className="truncate flex-1 text-left">{docsLegalLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform duration-150 ${
                        docsOpen ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {docsOpen && (
                    <div
                      role="group"
                      aria-label={docsLegalLabel}
                      data-testid={
                        isMobileDrawer
                          ? 'sidebar-mobile-docs-legal-menu'
                          : 'sidebar-docs-legal-menu'
                      }
                      className="ml-3.5 pl-2.5 border-l border-[var(--ag-sidebar-text)]/15 space-y-0.5 py-0.5"
                    >
                      {docsLegalSubItems.map((subItem) => {
                        const subBtnClass = isMobileDrawer
                          ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                              subItem.active
                                ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg]:text-[var(--primary)]'
                                : 'text-[var(--ag-sidebar-text)]/75 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                            }`
                          : subItem.active
                          ? 'ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-2.5 pr-4 py-1.5 text-xs font-bold transition-colors cursor-pointer'
                          : 'w-[calc(100%-0.75rem)] flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/75 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10';

                        return (
                          <button
                            key={subItem.id}
                            type="button"
                            data-testid={
                              isMobileDrawer
                                ? `sidebar-mobile-nav-${subItem.id}`
                                : `sidebar-nav-${subItem.id}`
                            }
                            onClick={() => handleItemClick(subItem.id, isMobileDrawer)}
                            className={subBtnClass}
                          >
                            {subItem.icon}
                            <span className="truncate flex-1 text-left">{subItem.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )
            )}

            {/* Showroom: Standalone button with quick open-site icon */}
            {sectionVisibility.showShowroomItem && (
              collapsed ? (
                <button
                  type="button"
                  data-testid={
                    isMobileDrawer ? 'sidebar-mobile-nav-showroom' : 'sidebar-nav-showroom'
                  }
                  onClick={() => handleItemClick('showroom', isMobileDrawer)}
                  onMouseEnter={(e) => showCollapsedTooltip(e, showroomNavLabel, collapsed)}
                  onMouseLeave={hideCollapsedTooltip}
                  onFocus={(e) => showCollapsedTooltip(e, showroomNavLabel, collapsed)}
                  onBlur={hideCollapsedTooltip}
                  aria-label={showroomNavLabel}
                  className={
                    activeView === 'showroom'
                      ? 'ag-sidebar-tab-active relative z-10 w-full h-10 rounded-l-2xl rounded-r-none flex items-center justify-center shrink-0 transition-colors cursor-pointer'
                      : `relative mx-auto w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                  }
                >
                  <Store className="w-4 h-4 shrink-0" />
                </button>
              ) : (
                <div
                  className={`relative flex items-center ${
                    isMobileDrawer
                      ? 'w-full'
                      : activeView === 'showroom'
                      ? 'w-full'
                      : 'w-[calc(100%-0.75rem)]'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={
                      isMobileDrawer ? 'sidebar-mobile-nav-showroom' : 'sidebar-nav-showroom'
                    }
                    onClick={() => handleItemClick('showroom', isMobileDrawer)}
                    className={
                      isMobileDrawer
                        ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] pl-3 ${
                            onOpenPublicShowroom ? 'pr-9' : 'pr-3'
                          } py-2 text-xs font-semibold transition-colors cursor-pointer ${
                            activeView === 'showroom'
                              ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg]:text-[var(--primary)]'
                              : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                          }`
                        : activeView === 'showroom'
                        ? `ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-3 ${
                            onOpenPublicShowroom ? 'pr-10' : 'pr-4'
                          } py-2 text-xs font-bold transition-colors cursor-pointer`
                        : `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] pl-3 ${
                            onOpenPublicShowroom ? 'pr-9' : 'pr-3'
                          } py-2 text-xs font-semibold transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10`
                    }
                  >
                    <Store className="w-4 h-4 shrink-0" />
                    <span className="truncate flex-1 text-left">{showroomNavLabel}</span>
                  </button>

                  {onOpenPublicShowroom && (
                    <a
                      href={publicShowroomUrl || '#showroom'}
                      data-testid={
                        isMobileDrawer
                          ? 'sidebar-mobile-nav-showroom-open'
                          : 'sidebar-nav-showroom-open'
                      }
                      title={openShowroomSiteLabel}
                      aria-label={openShowroomSiteLabel}
                      onClick={(e) => {
                        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                          e.preventDefault();
                          e.stopPropagation();
                          hideCollapsedTooltip();
                          onOpenPublicShowroom();
                          if (isMobileDrawer) {
                            onCloseMobile();
                          }
                        }
                      }}
                      className={`absolute ${
                        activeView === 'showroom' && !isMobileDrawer ? 'right-3' : 'right-1.5'
                      } top-1/2 -translate-y-1/2 z-20 w-6 h-6 rounded-lg flex items-center justify-center transition ${
                        activeView === 'showroom'
                          ? 'text-[var(--primary)] hover:bg-[var(--primary)]/15'
                          : 'text-[var(--ag-sidebar-text)]/70 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/15'
                      }`}
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )
            )}

            {/* Sold Vehicles */}
            {soldVehiclesNavItem.visible && (
              <>
                <div
                  className={
                    collapsed
                      ? 'mx-auto w-6 border-t border-[var(--ag-sidebar-text)]/15 my-1.5'
                      : isMobileDrawer
                      ? 'border-t border-[var(--ag-sidebar-text)]/15 my-2 pt-1'
                      : 'mr-3 border-t border-[var(--ag-sidebar-text)]/15 my-2 pt-1'
                  }
                />
                <button
                  type="button"
                  data-testid={
                    isMobileDrawer
                      ? `sidebar-mobile-nav-${soldVehiclesNavItem.id}`
                      : `sidebar-nav-${soldVehiclesNavItem.id}`
                  }
                  onClick={() => handleItemClick(soldVehiclesNavItem.id, isMobileDrawer)}
                  onMouseEnter={(e) =>
                    showCollapsedTooltip(e, soldVehiclesNavItem.label, collapsed)
                  }
                  onMouseLeave={hideCollapsedTooltip}
                  onFocus={(e) =>
                    showCollapsedTooltip(e, soldVehiclesNavItem.label, collapsed)
                  }
                  onBlur={hideCollapsedTooltip}
                  aria-label={collapsed ? soldVehiclesNavItem.label : undefined}
                  className={
                    collapsed
                      ? soldVehiclesNavItem.active
                        ? 'ag-sidebar-tab-active relative z-10 w-full h-10 rounded-l-2xl rounded-r-none flex items-center justify-center shrink-0 transition-colors cursor-pointer'
                        : `relative mx-auto w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                      : isMobileDrawer
                      ? `w-full flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                          soldVehiclesNavItem.active
                            ? 'bg-[var(--background)] text-[var(--foreground)] font-bold shadow-sm [&>svg]:text-[var(--primary)]'
                            : 'text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                        }`
                      : soldVehiclesNavItem.active
                      ? 'ag-sidebar-tab-active z-10 w-full flex items-center gap-2.5 rounded-l-2xl rounded-r-none pl-3 pr-4 py-2 text-xs font-bold transition-colors cursor-pointer'
                      : 'w-[calc(100%-0.75rem)] flex items-center gap-2.5 rounded-[var(--ag-button-radius)] px-3 py-2 text-xs font-semibold transition-colors cursor-pointer text-[var(--ag-sidebar-text)]/80 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                  }
                >
                  {soldVehiclesNavItem.icon}
                  {!collapsed && (
                    <span className="truncate flex-1 text-left">{soldVehiclesNavItem.label}</span>
                  )}
                </button>
              </>
            )}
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
              {sectionVisibility.showGearButton && (
                <div ref={gearContainerRef} className="relative flex justify-center">
                  <button
                    type="button"
                    data-testid={
                      isMobileDrawer ? 'sidebar-mobile-settings-btn' : 'sidebar-settings-btn'
                    }
                    onClick={() => {
                      hideCollapsedTooltip();
                      setProfileOpen(false);
                      setCollapsedContactsPopover(null);
                      setCollapsedDocsPopover(null);
                      setGearOpen((prev) => !prev);
                    }}
                    onMouseEnter={(e) => showCollapsedTooltip(e, t('navGarageSettings'), collapsed)}
                    onMouseLeave={hideCollapsedTooltip}
                    onFocus={(e) => showCollapsedTooltip(e, t('navGarageSettings'), collapsed)}
                    onBlur={hideCollapsedTooltip}
                    aria-haspopup="menu"
                    aria-expanded={gearOpen}
                    aria-label={t('navGarageSettings')}
                    className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                      gearOpen || isGearMenuActiveView(activeView)
                        ? 'bg-[var(--background)] text-[var(--primary)] ring-1 ring-[var(--border)] shadow-sm'
                        : `text-[var(--ag-sidebar-text)]/70 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                    }`}
                  >
                    <Settings className="w-4 h-4" />
                  </button>

                  {gearOpen &&
                    renderGearPopover('collapsed', gearContainerRef.current)}
                </div>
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
                      setGearOpen(false);
                      setCollapsedContactsPopover(null);
                      setCollapsedDocsPopover(null);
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
                    renderProfilePopover('collapsed', profileContainerRef.current)}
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
                    onClick={() => {
                      setGearOpen(false);
                      setProfileOpen((prev) => !prev);
                    }}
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
                    renderProfilePopover('expanded', profileContainerRef.current)}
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

              {sectionVisibility.showGearButton && (
                <div ref={gearContainerRef} className="relative shrink-0">
                  <button
                    type="button"
                    data-testid={
                      isMobileDrawer ? 'sidebar-mobile-settings-btn' : 'sidebar-settings-btn'
                    }
                    onClick={() => {
                      setProfileOpen(false);
                      setGearOpen((prev) => !prev);
                    }}
                    aria-haspopup="menu"
                    aria-expanded={gearOpen}
                    aria-label={t('navGarageSettings')}
                    title={t('navGarageSettings')}
                    className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition cursor-pointer ${
                      gearOpen || isGearMenuActiveView(activeView)
                        ? 'bg-[var(--background)] text-[var(--primary)] ring-1 ring-[var(--border)] shadow-sm'
                        : `text-[var(--ag-sidebar-text)]/70 hover:text-[var(--ag-sidebar-text)] ${iconHoverClass}`
                    }`}
                  >
                    <Settings className="w-4 h-4" />
                  </button>

                  {gearOpen &&
                    renderGearPopover('expanded', gearContainerRef.current)}
                </div>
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
      {isCollapsed &&
        hoveredTooltip &&
        !desktopProfileOpen &&
        !desktopGearOpen &&
        !collapsedContactsPopover &&
        !collapsedDocsPopover && (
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

      {/* Shared Transparent Click-Blocking Backdrop for Floating Sidebar Popovers */}
      {anyPopoverOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="sidebar-popover-backdrop"
            aria-hidden="true"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              closeAllPopovers();
            }}
            className="fixed inset-0 z-[9990] bg-transparent"
          />,
          document.body
        )}

      {/* Floating Contacts Popover when Desktop Sidebar is Collapsed */}
      {isCollapsed && collapsedContactsPopover && sectionVisibility.showContactsGroup && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={collapsedContactsRef}
            role="menu"
            data-testid="sidebar-collapsed-contacts-popover"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              top: collapsedContactsPopover.y,
              left: collapsedContactsPopover.x,
            }}
            className="fixed z-[9991] rounded-xl border border-[var(--ag-sidebar-border)] bg-[var(--ag-sidebar-bg)] text-[var(--ag-sidebar-text)] shadow-xl p-1.5 w-56 space-y-0.5"
          >
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ag-sidebar-text)]/60">
              {contactsGroupLabel}
            </div>
            {contactsSubItems.map((subItem) => (
              <button
                key={subItem.id}
                type="button"
                role="menuitem"
                data-testid={`sidebar-collapsed-nav-${subItem.id}`}
                onClick={() => handleItemClick(subItem.id, false)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer text-left ${
                  subItem.active
                    ? 'bg-[var(--ag-sidebar-text)]/15 text-[var(--ag-sidebar-text)] font-bold'
                    : 'text-[var(--ag-sidebar-text)]/85 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                }`}
              >
                {subItem.icon}
                <span className="truncate flex-1">{subItem.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}

      {/* Floating Documents & Law Popover when Desktop Sidebar is Collapsed */}
      {isCollapsed && collapsedDocsPopover && sectionVisibility.showDocsLegalGroup && typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={collapsedDocsRef}
            role="menu"
            data-testid="sidebar-collapsed-docs-popover"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            style={{
              top: collapsedDocsPopover.y,
              left: collapsedDocsPopover.x,
            }}
            className="fixed z-[9991] rounded-xl border border-[var(--ag-sidebar-border)] bg-[var(--ag-sidebar-bg)] text-[var(--ag-sidebar-text)] shadow-xl p-1.5 w-56 space-y-0.5"
          >
            <div className="px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[var(--ag-sidebar-text)]/60">
              {docsLegalLabel}
            </div>
            {docsLegalSubItems.map((subItem) => (
              <button
                key={subItem.id}
                type="button"
                role="menuitem"
                data-testid={`sidebar-collapsed-nav-${subItem.id}`}
                onClick={() => handleItemClick(subItem.id, false)}
                className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer text-left ${
                  subItem.active
                    ? 'bg-[var(--ag-sidebar-text)]/15 text-[var(--ag-sidebar-text)] font-bold'
                    : 'text-[var(--ag-sidebar-text)]/85 hover:text-[var(--ag-sidebar-text)] hover:bg-[var(--ag-sidebar-text)]/10'
                }`}
              >
                {subItem.icon}
                <span className="truncate flex-1">{subItem.label}</span>
              </button>
            ))}
          </div>,
          document.body
        )}

      {/* Mobile & Tablet Slide-Out Drawer (< lg / 1024px) */}
      {mobileOpen && (
        <div
          data-testid="mobile-sidebar-overlay"
          className="lg:hidden fixed inset-0 z-50 flex"
        >
          <div
            data-testid="mobile-sidebar-backdrop"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onCloseMobile();
            }}
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            aria-hidden="true"
          />
          <aside
            data-testid="mobile-sidebar-drawer"
            onClick={(e) => e.stopPropagation()}
            className="relative z-10 w-72 max-w-[85vw] h-full bg-[var(--ag-sidebar-bg)] text-[var(--ag-sidebar-text)] border-r border-[var(--ag-sidebar-border)] shadow-2xl"
          >
            {renderSidebarBody(false, true)}
          </aside>
        </div>
      )}
    </>
  );
};

