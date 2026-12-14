import { FeatureFlagsConfig, TeamPermissions } from '../types/garage';
import { Language, pickLocalized } from './i18nUtils';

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

export type MobileBottomNavTabId =
  | 'inventory'
  | 'expenses'
  | 'task'
  | 'reminder'
  | 'menu';

export type MobileBottomNavTarget =
  | 'inventory'
  | 'expenses'
  | 'task'
  | 'reminder'
  | 'menu';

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
  activeQuickModal?: 'task' | 'reminder' | 'expense' | null;
  hasOpenedGarage: boolean;
  canSeeOwnerFinances: boolean;
  featureFlags: Pick<FeatureFlagsConfig, 'expenseAnalytics'>;
  permissions: Pick<
    TeamPermissions,
    | 'canAddVehicles'
    | 'canEditAndSellVehicles'
    | 'canCreateDocsAndWarranty'
    | 'canUseChecklistAndReminders'
  >;
  lang: Language;
}): MobileBottomNavItemConfig[] {
  const {
    activeView,
    editReturnView,
    mobileSidebarOpen,
    activeQuickModal = null,
    hasOpenedGarage,
    canSeeOwnerFinances,
    permissions,
    lang,
  } = params;
  const L = (fr: string, ru: string, hy: string, ka: string) =>
    pickLocalized(lang, { fr, ru, hy, ka });

  const normalizedView =
    activeView === 'edit_vehicle' && editReturnView ? editReturnView : activeView;

  const canAddExpense =
    hasOpenedGarage &&
    (canSeeOwnerFinances ||
      permissions.canUseChecklistAndReminders ||
      permissions.canEditAndSellVehicles ||
      permissions.canAddVehicles);

  const canUseTasksAndReminders =
    hasOpenedGarage && permissions.canUseChecklistAndReminders;

  return [
    {
      id: 'inventory',
      target: 'inventory',
      label: L('Parc', 'Склад', 'Պահեստ', 'საწყობი'),
      active:
        !mobileSidebarOpen &&
        !activeQuickModal &&
        hasOpenedGarage &&
        (normalizedView === 'desktop' || normalizedView === 'new_vehicle'),
      disabled: !hasOpenedGarage,
    },
    {
      id: 'expenses',
      target: 'expenses',
      label: L('+ Frais', '+ Расход', '+ Ծախս', '+ ხარջი'),
      active: !mobileSidebarOpen && activeQuickModal === 'expense',
      disabled: !canAddExpense,
    },
    {
      id: 'task',
      target: 'task',
      label: L('Tâche', 'Задача', 'Խնդիր', 'დავალება'),
      active: !mobileSidebarOpen && activeQuickModal === 'task',
      disabled: !canUseTasksAndReminders,
    },
    {
      id: 'reminder',
      target: 'reminder',
      label: L('Rappel', 'Напоминание', 'Հիշեցում', 'შეხსენება'),
      active: !mobileSidebarOpen && activeQuickModal === 'reminder',
      disabled: !canUseTasksAndReminders,
    },
    {
      id: 'menu',
      target: 'menu',
      label: L('Menu', 'Меню', 'Մենյու', 'მენიու'),
      active: mobileSidebarOpen,
      disabled: false,
    },
  ];
}

export interface QuickVehicleSelectOption {
  value: string;
  label: string;
}

export function formatQuickVehicleOptionLabel(vehicle: {
  make?: string | null;
  model?: string | null;
  registrationNumber?: string | null;
}): string {
  const title = [vehicle.make, vehicle.model]
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(' ');
  const plate = (vehicle.registrationNumber || '').trim();
  if (title && plate) return `${title} · ${plate}`;
  if (title) return title;
  if (plate) return plate;
  return '—';
}

export function buildQuickVehicleSelectOptions(
  vehicles: ReadonlyArray<{
    id: string;
    make?: string | null;
    model?: string | null;
    registrationNumber?: string | null;
    status?: string | null;
  }>,
  unlinkedLabel: string
): QuickVehicleSelectOption[] {
  const active: QuickVehicleSelectOption[] = [];
  const sold: QuickVehicleSelectOption[] = [];

  for (const v of vehicles) {
    const option: QuickVehicleSelectOption = {
      value: v.id,
      label: formatQuickVehicleOptionLabel(v),
    };
    if (v.status === 'sold') {
      sold.push(option);
    } else {
      active.push(option);
    }
  }

  return [{ value: '', label: unlinkedLabel }, ...active, ...sold];
}
