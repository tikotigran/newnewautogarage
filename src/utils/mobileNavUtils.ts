import { FeatureFlagsConfig, TeamPermissions } from '../types/garage';
import { Language, pickLocalized } from './i18nUtils';
import { isContactsActiveView } from './sidebarNavUtils';

export interface MobileHeaderTitleParams {
  activeView: string;
  hasSelectedVehicle: boolean;
  selectedVehicleTitle?: string | null;
  garageName?: string | null;
  lang: Language;
}

export function resolveMobileHeaderTitle(params: MobileHeaderTitleParams): string {
  const { activeView, hasSelectedVehicle, selectedVehicleTitle, garageName, lang } = params;
  const L = (fr: string, ru: string, hy: string, ka: string) =>
    pickLocalized(lang, { fr, ru, hy, ka });

  if (hasSelectedVehicle && activeView === 'desktop') {
    const clean = selectedVehicleTitle?.trim();
    return clean || L('Véhicule', 'Автомобиль', 'Մեքենա', 'ავტომობილი');
  }

  switch (activeView) {
    case 'desktop':
      return L('Parc auto', 'Склад', 'Ավտոպարկ', 'ავტოპარკი');
    case 'sold_vehicles':
      return L('Vendus', 'Проданные', 'Վաճառված', 'გაყიდული');
    case 'new_vehicle':
      return L('Nouveau véhicule', 'Новый авто', 'Նոր մեքենա', 'ახალი ავტო');
    case 'edit_vehicle':
      return L('Modifier', 'Редактирование', 'Խմբագրում', 'რედაქტირება');
    case 'analytics':
      return L('Finances & P&L', 'Финансы', 'Ֆինանսներ', 'ფინանսები');
    case 'clients':
      return L('Clients', 'Клиенты', 'Հաճախորդներ', 'კლიენტები');
    case 'suppliers':
      return L('Fournisseurs', 'Поставщики', 'Մատակարարներ', 'მომწოდებლები');
    case 'billing':
      return L('Devis & Factures', 'Счета', 'Հաշիվներ', 'ინვოისები');
    case 'reminders':
      return L('Rappels', 'Напоминания', 'Հիշեցումներ', 'შეხსენებები');
    case 'documents':
      return L('Documents', 'Документы', 'Փաստաթղթեր', 'დოკუმენტები');
    case 'police_book':
      return L('Livre de police', 'Книга учёта', 'Գրանցամատյան', 'აღრიცხვის წიგნი');
    case 'warranty':
      return L('Garantie', 'Гарантия', 'Երաշխիք', 'გარანტია');
    case 'showroom':
      return L('Site Vitrine', 'Витрина', 'Ցուցափեղկ', 'ვიტრინა');
    case 'exports':
      return L('Export & Backup', 'Экспорт', 'Արտահանում', 'ექსპორტი');
    case 'settings':
      return L('Paramètres', 'Настройки', 'Կարգավորումներ', 'პარამետრები');
    case 'admin':
      return L('Administration', 'Админ', 'Ադմին', 'ადმინი');
    default:
      return garageName?.trim() || 'AutoGarage Manager';
  }
}

export type MobileBottomNavTabId = 'inventory' | 'contacts' | 'finances' | 'menu';
export type MobileBottomNavTarget = 'inventory' | 'clients' | 'analytics' | 'billing' | 'menu';

export interface MobileBottomNavItemConfig {
  id: MobileBottomNavTabId;
  target: MobileBottomNavTarget;
  label: string;
  active: boolean;
  disabled: boolean;
}

export function resolveMobileBottomNavItems(params: {
  activeView: string;
  editReturnView?: string;
  mobileSidebarOpen: boolean;
  hasOpenedGarage: boolean;
  canSeeOwnerFinances: boolean;
  featureFlags: Pick<FeatureFlagsConfig, 'expenseAnalytics'>;
  permissions: Pick<TeamPermissions, 'canCreateDocsAndWarranty'>;
  lang: Language;
}): MobileBottomNavItemConfig[] {
  const {
    activeView,
    editReturnView,
    mobileSidebarOpen,
    hasOpenedGarage,
    canSeeOwnerFinances,
    featureFlags,
    permissions,
    lang,
  } = params;
  const L = (fr: string, ru: string, hy: string, ka: string) =>
    pickLocalized(lang, { fr, ru, hy, ka });

  const normalizedView = activeView === 'edit_vehicle' && editReturnView ? editReturnView : activeView;

  const canOpenAnalytics = hasOpenedGarage && featureFlags.expenseAnalytics && canSeeOwnerFinances;
  const canOpenBilling = hasOpenedGarage && permissions.canCreateDocsAndWarranty;
  const financesTarget: MobileBottomNavTarget = canOpenAnalytics ? 'analytics' : 'billing';
  const financesDisabled = !canOpenAnalytics && !canOpenBilling;

  return [
    {
      id: 'inventory',
      target: 'inventory',
      label: L('Parc', 'Склад', 'Ավտոպարկ', 'საწყობი'),
      active:
        !mobileSidebarOpen &&
        hasOpenedGarage &&
        (normalizedView === 'desktop' || normalizedView === 'new_vehicle'),
      disabled: !hasOpenedGarage,
    },
    {
      id: 'contacts',
      target: 'clients',
      label: L('Contacts', 'Контакты', 'Կոնտակտներ', 'კონტაქტები'),
      active: !mobileSidebarOpen && hasOpenedGarage && isContactsActiveView(normalizedView),
      disabled: !hasOpenedGarage,
    },
    {
      id: 'finances',
      target: financesTarget,
      label: L('Finances', 'Финансы', 'Ֆինանսներ', 'ფინանսები'),
      active:
        !mobileSidebarOpen &&
        hasOpenedGarage &&
        (normalizedView === 'analytics' || normalizedView === 'billing'),
      disabled: financesDisabled,
    },
    {
      id: 'menu',
      target: 'menu',
      label: L('Menu', 'Меню', 'Մենյու', 'მენიუ'),
      active: mobileSidebarOpen,
      disabled: false,
    },
  ];
}
