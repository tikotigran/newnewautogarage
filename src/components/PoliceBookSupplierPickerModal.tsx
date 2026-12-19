import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Building2,
  Check,
  Loader2,
  Plus,
  Search,
  User,
  X,
} from 'lucide-react';
import { Supplier, Vehicle } from '../types/garage';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import {
  filterSuppliersForPicker,
  formatSupplierDisplayIdentity,
  formatSupplierFullAddress,
} from '../utils/policeBook';
import { getSupplierTypeLabel, inferSupplierMode } from '../utils/suppliers';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { SupplierFormPage } from './SupplierFormPage';

interface PoliceBookSupplierPickerModalProps {
  isOpen: boolean;
  vehicle: Vehicle | null;
  suppliers: Supplier[];
  userId: string;
  activeGarageId: string | null;
  onSelectSupplier: (vehicle: Vehicle, supplier: Supplier) => Promise<void> | void;
  onClose: () => void;
}

export const PoliceBookSupplierPickerModal: React.FC<PoliceBookSupplierPickerModalProps> = ({
  isOpen,
  vehicle,
  suppliers,
  userId,
  activeGarageId,
  onSelectSupplier,
  onClose,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [linkingSupplierId, setLinkingSupplierId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const active = isOpen && Boolean(vehicle);
  useBodyScrollLock(active);

  useEffect(() => {
    if (!active) return;
    setSearchQuery('');
    setIsCreating(false);
    setLinkingSupplierId(null);
    setErrorMsg(null);
    const timer = window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [active, vehicle?.id]);

  useEffect(() => {
    if (!active) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (isCreating) {
          setIsCreating(false);
        } else {
          onClose();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [active, isCreating, onClose]);

  const filteredSuppliers = useMemo(
    () => filterSuppliersForPicker(suppliers, searchQuery, lang),
    [suppliers, searchQuery, lang]
  );

  if (!active || !vehicle) return null;

  const vehicleDesignation = [
    vehicle.make?.trim(),
    (vehicle.commercialDesignation || vehicle.model || '').trim(),
  ]
    .filter(Boolean)
    .join(' ');
  const regPlate = (vehicle.registrationNumber || '').trim().toUpperCase();

  const handleChooseSupplier = async (supplier: Supplier) => {
    if (linkingSupplierId) return;
    setErrorMsg(null);
    setLinkingSupplierId(supplier.id);
    try {
      await onSelectSupplier(vehicle, supplier);
      onClose();
    } catch (err) {
      console.error('Link supplier error:', err);
      setErrorMsg(
        L(
          'Impossible de lier ce fournisseur au véhicule.',
          'Не удалось привязать поставщика к автомобилю.',
          'Չհաջողվեց կցել մատակարարին մեքենային։',
          'მომწოდებლის მიბმა ვერ მოხერხდა.'
        )
      );
    } finally {
      setLinkingSupplierId(null);
    }
  };

  const isSupplierMissingR321Data = (s: Supplier): boolean => {
    const mode = inferSupplierMode(s);
    const hasAddress = Boolean(formatSupplierFullAddress(s));
    if (!hasAddress) return true;
    if (mode === 'professional') {
      return !((s.siret || '').trim() || (s.vatNumber || '').trim());
    }
    return !(
      s.identityDocType &&
      (s.identityDocNumber || '').trim() &&
      (s.identityDocIssueDate || '').trim() &&
      (s.identityDocIssuer || '').trim()
    );
  };

  return createPortal(
    <div
      data-testid="police-supplier-picker-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !linkingSupplierId) {
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={L(
          'Sélectionner un fournisseur / vendeur',
          'Выбрать поставщика',
          'Ընտրել մատակարար',
          'მომწოდებლის არჩევა'
        )}
        className={`w-full ${
          isCreating ? 'max-w-3xl' : 'max-w-2xl'
        } max-h-[88vh] flex flex-col bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] shadow-2xl overflow-hidden`}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[var(--background)]/75 border-b border-[var(--border)] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold text-[var(--foreground)]">
              {isCreating
                ? L(
                    'Nouveau fournisseur / vendeur',
                    'Новый поставщик / продавец',
                    'Նոր մատակարար / վաճառող',
                    'ახალი მომწოდებელი / გამყიდველი'
                  )
                : L(
                    'Lier un fournisseur au véhicule',
                    'Выбрать поставщика для авто',
                    'Ընտրել մատակարար մեքենայի համար',
                    'მომწოდებლის არჩევა ავტომობილისთვის'
                  )}
            </h2>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5 truncate">
              {vehicleDesignation || '—'}
              {regPlate ? ` · ${regPlate}` : ''}
              {' · '}
              {L('1. Entrée / Achat', '1. Поступление', '1. Մուտք', '1. შემოსვლა')}
            </p>
          </div>
          <button
            type="button"
            data-testid="police-supplier-picker-close-btn"
            disabled={Boolean(linkingSupplierId)}
            onClick={onClose}
            aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
            className="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {isCreating ? (
          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            <SupplierFormPage
              editingSupplier={null}
              userId={userId}
              activeGarageId={activeGarageId}
              returnTargetLabel={L(
                'Retour à la liste',
                'Назад к выбору поставщика',
                'Վերադառնալ ցուցակին',
                'უკან სიაზე'
              )}
              onCancel={() => setIsCreating(false)}
              onSaved={async (created) => {
                await handleChooseSupplier(created);
              }}
            />
          </div>
        ) : (
          <>
            {/* Search & Create toolbar */}
            <div className="px-4 sm:px-5 py-3 border-b border-[var(--border)] flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <div className="relative flex-1 min-w-0">
                <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={searchInputRef}
                  type="text"
                  data-testid="police-supplier-picker-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={L(
                    'Nom, société, type, ville ou SIRET...',
                    'Поиск: имя, компания, тип, город или SIRET...',
                    'Որոնում՝ անուն, ընկերություն, տիպ, քաղաք կամ SIRET...',
                    'ძიება: სახელი, კომპანია, ტიპი, ქალაქი ან SIRET...'
                  )}
                  {...getNoAutofillProps('police_supplier_picker_search')}
                  className="w-full pl-9 pr-3 py-2 bg-[var(--background)] border border-[var(--border)] rounded-[var(--ag-button-radius)] text-xs text-[var(--foreground)] placeholder-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>

              <button
                type="button"
                data-testid="police-supplier-picker-create-btn"
                onClick={() => setIsCreating(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[var(--ag-button-radius)] bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>
                  {L(
                    'Créer fournisseur',
                    'Создать поставщика',
                    'Ստեղծել մատակարար',
                    'მომწოდებლის შექმნა'
                  )}
                </span>
              </button>
            </div>

            {errorMsg && (
              <div className="mx-4 sm:mx-5 mt-3 px-3 py-2 rounded-lg bg-[var(--ag-expense-color)]/12 border border-[var(--ag-expense-color)]/35 text-xs text-[var(--ag-expense-color)] flex items-center gap-2 shrink-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Supplier List */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-1.5">
              {filteredSuppliers.length === 0 ? (
                <div className="py-8 px-4 text-center space-y-2.5 border border-dashed border-[var(--border)] rounded-xl bg-[var(--background)]/40">
                  <Building2 className="w-6 h-6 text-[var(--muted-foreground)]/60 mx-auto" />
                  <div className="text-xs font-semibold text-[var(--foreground)]">
                    {suppliers.length === 0
                      ? L(
                          'Aucun fournisseur enregistré',
                          'Список поставщиков пуст',
                          'Մատակարարների ցուցակը դատարկ է',
                          'მომწოდებლების სია ცარიელია'
                        )
                      : L(
                          'Aucun fournisseur ne correspond à la recherche',
                          'По запросу поставщики не найдены',
                          'Որոնմամբ մատակարար չի գտնվել',
                          'ძიებით მომწოდებელი ვერ მოიძებნა'
                        )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCreating(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--primary)]/12 hover:bg-[var(--primary)]/20 border border-[var(--primary)]/35 text-xs font-bold text-[var(--primary)] transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {L(
                        'Créer un fournisseur',
                        'Создать поставщика',
                        'Ստեղծել մատակարար',
                        'მომწოდებლის შექმნა'
                      )}
                    </span>
                  </button>
                </div>
              ) : (
                filteredSuppliers.map((supplier) => {
                  const mode = inferSupplierMode(supplier);
                  const displayName = formatSupplierDisplayIdentity(supplier, vehicle) || supplier.name;
                  const typeLabel = getSupplierTypeLabel(supplier.type, lang);
                  const locality = [supplier.postalCode?.trim(), supplier.city?.trim()]
                    .filter(Boolean)
                    .join(' ');
                  const addressSummary =
                    locality || formatSupplierFullAddress(supplier) || '';
                  const taxCode =
                    mode === 'professional'
                      ? (supplier.siret || supplier.vatNumber || '').trim()
                      : '';
                  const isCurrentlyLinked = vehicle.supplierId === supplier.id;
                  const isLinking = linkingSupplierId === supplier.id;
                  const incompleteR321 = isSupplierMissingR321Data(supplier);

                  return (
                    <button
                      key={supplier.id}
                      type="button"
                      data-testid={`police-supplier-option-${supplier.id}`}
                      disabled={Boolean(linkingSupplierId)}
                      onClick={() => void handleChooseSupplier(supplier)}
                      className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-center justify-between gap-3 cursor-pointer disabled:opacity-60 ${
                        isCurrentlyLinked
                          ? 'bg-[var(--primary)]/10 border-[var(--primary)]'
                          : 'bg-[var(--background)]/60 border-[var(--border)]/70 hover:border-[var(--primary)]/60 hover:bg-[var(--surface-muted)]/60'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 h-8 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] flex items-center justify-center text-[var(--primary)] shrink-0 mt-0.5">
                          {mode === 'professional' ? (
                            <Building2 className="w-4 h-4" />
                          ) : (
                            <User className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="text-xs sm:text-sm font-bold text-[var(--foreground)] truncate">
                              {displayName}
                            </span>
                            <span className="text-[11px] text-[var(--muted-foreground)]">
                              {typeLabel}
                            </span>
                            {incompleteR321 && (
                              <span
                                className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--warning)]"
                                title={L(
                                  'Champs Art. R321-3 incomplets',
                                  'Часть данных для ст. R321-3 не заполнена',
                                  'R321-3 տվյալները թերի են',
                                  'R321-3 მონაცემები არასრულია'
                                )}
                              >
                                <AlertTriangle className="w-3 h-3 shrink-0" />
                                <span>{L('Incomplet', 'Неполный', 'Թերի', 'არასრული')}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-[var(--muted-foreground)] flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                            {addressSummary && <span className="truncate">{addressSummary}</span>}
                            {taxCode && (
                              <span className="font-mono text-[11px]">
                                {addressSummary ? '· ' : ''}
                                SIRET/TVA: {taxCode}
                              </span>
                            )}
                            {!addressSummary && !taxCode && (
                              <span className="opacity-75">
                                {L(
                                  'Adresse non renseignée',
                                  'Адрес не указан',
                                  'Հասցեն նշված չէ',
                                  'მისამართი არ არის მითითებული'
                                )}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0">
                        {isLinking ? (
                          <Loader2 className="w-4 h-4 text-[var(--primary)] animate-spin" />
                        ) : isCurrentlyLinked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-[11px] font-bold">
                            <Check className="w-3 h-3" />
                            <span>{L('Lié', 'Привязан', 'Կցված է', 'მიბმულია')}</span>
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-lg bg-[var(--surface-muted)] border border-[var(--border)] text-[11px] font-semibold text-[var(--foreground)]">
                            {L('Choisir', 'Выбрать', 'Ընտրել', 'არჩევა')}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};
