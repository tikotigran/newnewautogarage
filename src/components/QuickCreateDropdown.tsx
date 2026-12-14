import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Car,
  ChevronDown,
  FileCode2,
  Plus,
  Receipt,
  ShoppingBag,
  TrendingUp,
  UserPlus,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { TeamPermissions } from '../types/garage';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { computeFloatingMenuCoords } from '../utils/overlayLockUtils';

export type QuickCreateAction =
  | 'vehicles'
  | 'purchases'
  | 'sales'
  | 'expenses'
  | 'facturx'
  | 'clients';

interface QuickCreateDropdownProps {
  onSelectAction: (action: QuickCreateAction) => void;
  teamPermissions?: TeamPermissions;
  canViewOwnerFinances?: boolean;
}

export const QuickCreateDropdown: React.FC<QuickCreateDropdownProps> = ({
  onSelectAction,
  teamPermissions,
  canViewOwnerFinances = true,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number }>({ top: 56, left: 8 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useBodyScrollLock(isOpen);

  const updateCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const menuWidth = menuRef.current?.offsetWidth || 224;
    const menuHeight = menuRef.current?.offsetHeight || 280;
    const next = computeFloatingMenuCoords({
      triggerRect: rect,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      menuWidth,
      menuHeight,
      align: 'right',
      offset: 8,
      margin: 8,
    });
    setCoords({ top: next.top, left: next.left });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateCoords();
  }, [isOpen, updateCoords]);

  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    window.addEventListener('resize', updateCoords);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updateCoords);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, updateCoords]);

  const items: {
    id: QuickCreateAction;
    label: string;
    icon: React.ReactNode;
    accentClass: string;
    visible: boolean;
  }[] = [
    {
      id: 'vehicles',
      label: L('+ Véhicules', '+ Автомобили', '+ Ավտոմեքենաներ', '+ ავტომობილები'),
      icon: <Car className="w-4 h-4" />,
      accentClass: 'text-[var(--primary)] bg-[var(--primary)]/12',
      visible: teamPermissions ? teamPermissions.canAddVehicles : true,
    },
    {
      id: 'purchases',
      label: L('+ Achats', '+ Покупки', '+ Գնումներ', '+ შესყიդვები'),
      icon: <ShoppingBag className="w-4 h-4" />,
      accentClass: 'text-[var(--ag-info-color)] bg-[var(--ag-info-color)]/12',
      visible: canViewOwnerFinances,
    },
    {
      id: 'sales',
      label: L('+ Ventes', '+ Продажи', '+ Վաճառքներ', '+ გაყიდვები'),
      icon: <TrendingUp className="w-4 h-4" />,
      accentClass: 'text-[var(--primary)] bg-[var(--primary)]/12',
      visible: teamPermissions ? teamPermissions.canEditAndSellVehicles : true,
    },
    {
      id: 'expenses',
      label: L('+ Dépenses', '+ Расходы', '+ Ծախսեր', '+ ხარჯები'),
      icon: <Receipt className="w-4 h-4" />,
      accentClass: 'text-[var(--ag-expense-color)] bg-[var(--ag-expense-color)]/12',
      visible:
        canViewOwnerFinances ||
        !teamPermissions ||
        teamPermissions.canUseChecklistAndReminders ||
        teamPermissions.canEditAndSellVehicles ||
        teamPermissions.canAddVehicles,
    },
    {
      id: 'facturx',
      label: L(
        '+ Factures Factur-X',
        '+ Счета Factur-X',
        '+ Factur-X հաշիվներ',
        '+ Factur-X ინვოისები'
      ),
      icon: <FileCode2 className="w-4 h-4" />,
      accentClass: 'text-[var(--success)] bg-[var(--success)]/12',
      visible:
        canViewOwnerFinances &&
        (teamPermissions ? teamPermissions.canCreateDocsAndWarranty : true),
    },
    {
      id: 'clients',
      label: L('+ Nouveau client', '+ Новый клиент', '+ Նոր հաճախորդ', '+ ახალი კლიენტი'),
      icon: <UserPlus className="w-4 h-4" />,
      accentClass: 'text-[var(--ag-info-color)] bg-[var(--ag-info-color)]/12',
      visible: true,
    },
  ];
  const visibleItems = items.filter((item) => item.visible);

  if (visibleItems.length === 0) return null;

  const triggerLabel = L('Ajouter', 'Добавить', 'Ավելացնել', 'დამატება');

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        data-testid="global-quick-create-btn"
        aria-label={triggerLabel}
        title={triggerLabel}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="inline-flex items-center justify-center gap-1.5 h-9 w-9 md:w-auto px-0 md:px-3.5 md:py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 shadow-sm transition cursor-pointer whitespace-nowrap shrink-0"
      >
        <Plus className="w-4 h-4 shrink-0" />
        <span className="hidden md:inline">{triggerLabel}</span>
        <ChevronDown
          className={`hidden md:block w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              data-testid="global-quick-create-backdrop"
              aria-hidden="true"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="fixed inset-0 z-[9990] bg-transparent"
            />
            <div
              ref={menuRef}
              role="menu"
              data-testid="global-quick-create-menu"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: coords.top,
                left: coords.left,
              }}
              className="w-56 rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-2xl p-1.5 z-[9991] animate-in fade-in zoom-in-95 duration-150"
            >
              {visibleItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  data-testid={`quick-create-item-${item.id}`}
                  onClick={() => {
                    setIsOpen(false);
                    onSelectAction(item.id);
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition text-left cursor-pointer"
                >
                  <span
                    className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${item.accentClass}`}
                  >
                    {item.icon}
                  </span>
                  <span className="truncate">{item.label}</span>
                </button>
              ))}
            </div>
          </>,
          document.body
        )}
    </div>
  );
};
