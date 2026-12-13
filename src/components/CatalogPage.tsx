import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Edit3,
  Layers,
  Package,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { BillingCatalogItem, BillingCatalogType } from '../types/garage';
import {
  computeUnitTtcFromHt,
  filterCatalogItems,
  getBillingCatalogShortBadge,
} from '../utils/billing';
import { deleteCatalogItem, saveCatalogItem, seedDefaultBillingCatalog } from '../services/billingService';
import { formatEuro } from '../utils/finance';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { SensitiveAmount } from './SensitiveAmount';
import { ThemedSelect } from './ThemedSelect';

interface CatalogPageProps {
  items: BillingCatalogItem[];
  userId: string;
  activeGarageId: string | null;
  hideSensitivePrices?: boolean;
  onBack: () => void;
  onToast?: (msg: string) => void;
}

export const CatalogPage: React.FC<CatalogPageProps> = ({
  items,
  userId,
  activeGarageId,
  hideSensitivePrices = false,
  onBack,
  onToast,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | BillingCatalogType>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BillingCatalogItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  // Form state
  const [itemType, setItemType] = useState<BillingCatalogType>('piece');
  const [refCode, setRefCode] = useState('');
  const [name, setName] = useState('');
  const [purchasePriceHt, setPurchasePriceHt] = useState<string>('');
  const [salePriceHt, setSalePriceHt] = useState<string>('0');
  const [vatRate, setVatRate] = useState<string>('20');
  const [formError, setFormError] = useState<string | null>(null);

  const filteredItems = useMemo(
    () => filterCatalogItems(items, { searchQuery, typeFilter }),
    [items, searchQuery, typeFilter]
  );

  const openNewForm = () => {
    setEditingItem(null);
    setItemType('piece');
    setRefCode('');
    setName('');
    setPurchasePriceHt('');
    setSalePriceHt('');
    setVatRate('20');
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (item: BillingCatalogItem) => {
    setEditingItem(item);
    setItemType(item.type);
    setRefCode(item.ref || '');
    setName(item.name);
    setPurchasePriceHt(
      item.purchasePriceHt !== undefined && item.purchasePriceHt !== null
        ? String(item.purchasePriceHt)
        : ''
    );
    setSalePriceHt(String(item.salePriceHt ?? 0));
    setVatRate(String(item.vatRate ?? 20));
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setFormError(
        L(
          'La désignation est obligatoire.',
          'Укажите название позиции.',
          'Անվանումը պարտադիր է։',
          'დასახელება სავალდებულოა.'
        )
      );
      return;
    }
    const parsedSale = Math.max(0, Number(salePriceHt) || 0);
    const parsedPurchase =
      purchasePriceHt.trim() !== '' ? Math.max(0, Number(purchasePriceHt) || 0) : undefined;
    const parsedVat = Math.max(0, Math.min(100, Number(vatRate) || 0));

    try {
      setIsSaving(true);
      await saveCatalogItem({
        id: editingItem?.id,
        userId,
        garageId: activeGarageId || undefined,
        type: itemType,
        ref: refCode.trim() || undefined,
        name: trimmedName,
        purchasePriceHt: parsedPurchase,
        salePriceHt: parsedSale,
        vatRate: parsedVat,
      });
      setIsFormOpen(false);
      setEditingItem(null);
      onToast?.(
        editingItem
          ? L('Article mis à jour.', 'Позиция каталога обновлена.', 'Դիրքը թարմացվել է։', 'პოზიცია განახლდა.')
          : L('Article ajouté au catalogue.', 'Позиция добавлена в каталог.', 'Դիրքը ավելացվել է։', 'პოზიცია დაემატა.')
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleSeedDefaults = async () => {
    try {
      setIsSeeding(true);
      await seedDefaultBillingCatalog(userId, activeGarageId || undefined);
      onToast?.(
        L(
          'Modèles de catalogue ajoutés.',
          'Стандартные позиции загружены в каталог.',
          'Կաղապարները ավելացվել են։',
          'სტანდარტული პოზიციები დაემატა.'
        )
      );
    } finally {
      setIsSeeding(false);
    }
  };

  const previewTtc = computeUnitTtcFromHt(Number(salePriceHt) || 0, Number(vatRate) || 0);

  return (
    <div data-testid="billing-catalog-page" className="space-y-5 scroll-mt-20">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <button
            type="button"
            data-testid="catalog-back-btn"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--ag-button-radius)] bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
            <span>{L('Retour', 'Назад к документам', 'Հետ', 'უკან')}</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-extrabold text-[var(--foreground)] tracking-tight truncate">
              {L('Catalogue pièces & prestations', 'Каталог запчастей и услуг', 'Պահեստամասերի և ծառայությունների կատալոգ', 'ნაწილების და მომსახურების კატალოგი')}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
              {L(
                'Tarifs prédéfinis pour l’insertion rapide dans vos devis, factures et ordres de réparation',
                'Готовые шаблоны запчастей, работ и пакетов для быстрой вставки в сметы, счета и заказ-наряды',
                'Պատրաստի կաղապարներ արագ տեղադրման համար',
                'მზა შაბლონები სწრაფი დამატებისთვის'
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {items.length === 0 && (
            <button
              type="button"
              data-testid="catalog-seed-btn"
              onClick={() => void handleSeedDefaults()}
              disabled={isSeeding}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>{L('Charger modèles', 'Загрузить шаблоны', 'Բեռնել կաղապարներ', 'შაბლონების ჩატვირთვა')}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="catalog-add-btn"
            onClick={openNewForm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 shadow-sm transition cursor-pointer"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span>{L('Nouvel article', 'Добавить позицию', 'Ավելացնել դիրք', 'ახალი პოზიცია')}</span>
          </button>
        </div>
      </div>

      {/* Create / Edit Form */}
      {isFormOpen && (
        <form
          onSubmit={(e) => void handleSave(e)}
          data-testid="catalog-form"
          className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border)]">
            <h2 className="text-sm font-bold text-[var(--foreground)]">
              {editingItem
                ? L('Modifier l’article', 'Редактировать позицию', 'Խմբագրել դիրքը', 'პოზიციის რედაქტირება')
                : L('Ajouter au catalogue', 'Новая позиция каталога', 'Նոր դիրք', 'ახალი პოზიცია')}
            </h2>
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
              className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {formError && (
            <div className="rounded-lg bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)] text-xs font-semibold px-3 py-2">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {L('Type', 'Тип', 'Տեսակ', 'ტიპი')}
              </label>
              <ThemedSelect
                testId="catalog-type-select"
                value={itemType}
                onChange={(val) => setItemType(val as BillingCatalogType)}
                options={[
                  { value: 'piece', label: L('Pièce (P)', 'Запчасть (P)', 'Պահեստամաս (P)', 'ნაწილი (P)') },
                  { value: 'forfait', label: L('Forfait (F)', 'Пакет (F)', 'Փաթեթ (F)', 'პაკეტი (F)') },
                  { value: 'labor', label: L('Main d’œuvre (MO)', 'Работа (MO)', 'Աշխատանք (MO)', 'სამუშაო (MO)') },
                ]}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {L('Réf / SKU', 'Артикул / Réf', 'Կոդ / Réf', 'არტიკული / Réf')}
              </label>
              <input
                type="text"
                data-testid="catalog-ref-input"
                value={refCode}
                onChange={(e) => setRefCode(e.target.value)}
                placeholder="ex: PLQ-AV"
                className="w-full rounded-lg bg-[var(--surface-muted)]/60 border border-[var(--border)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40"
                {...getNoAutofillProps('catalog-ref')}
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {L('Désignation *', 'Наименование *', 'Անվանում *', 'დასახელება *')}
              </label>
              <input
                type="text"
                data-testid="catalog-name-input"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={L('ex: Vidange moteur + filtre', 'напр. Замена масла и фильтра', 'օր. Յուղի փոխարինում', 'მაგ. ზეთის შეცვლა')}
                required
                className="w-full rounded-lg bg-[var(--surface-muted)]/60 border border-[var(--border)] px-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40"
                {...getNoAutofillProps('catalog-name')}
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {L('Prix d’achat HT (€)', 'Закуп. цена HT (€)', 'Գնման գին HT (€)', 'შესყიდვის ფასი HT (€)')}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                data-testid="catalog-purchase-input"
                value={purchasePriceHt}
                onChange={(e) => setPurchasePriceHt(e.target.value)}
                placeholder="0.00"
                className="w-full rounded-lg bg-[var(--surface-muted)]/60 border border-[var(--border)] px-3 py-2 text-xs text-[var(--foreground)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                {L('Prix vente HT (€) *', 'Цена продажи HT (€) *', 'Վաճառքի գին HT (€) *', 'გაყიდვის ფასი HT (€) *')}
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                data-testid="catalog-sale-input"
                value={salePriceHt}
                onChange={(e) => setSalePriceHt(e.target.value)}
                placeholder="0.00"
                required
                className="w-full rounded-lg bg-[var(--surface-muted)]/60 border border-[var(--border)] px-3 py-2 text-xs text-[var(--foreground)] tabular-nums focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-3">
              <div className="w-32">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  {L('TVA (%)', 'НДС (%)', 'ԱԱՀ (%)', 'დღგ (%)')}
                </label>
                <ThemedSelect
                  testId="catalog-vat-select"
                  value={vatRate}
                  onChange={setVatRate}
                  options={[
                    { value: '20', label: '20 %' },
                    { value: '10', label: '10 %' },
                    { value: '5.5', label: '5.5 %' },
                    { value: '0', label: '0 %' },
                  ]}
                />
              </div>
              <div className="pt-4 text-xs text-[var(--muted-foreground)]">
                {L('Prix TTC estimé :', 'Цена TTC :', 'Գինը TTC :', 'ფასი TTC :')}{' '}
                <span className="font-extrabold text-[var(--foreground)] tabular-nums">
                  {formatEuro(previewTtc)}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] hover:opacity-90 transition cursor-pointer"
              >
                {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
              </button>
              <button
                type="submit"
                data-testid="catalog-save-btn"
                disabled={isSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                <Check className="w-3.5 h-3.5" />
                <span>{L('Enregistrer', 'Сохранить', 'Պահպանել', 'შენახვა')}</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Search & Type Filter */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            data-testid="catalog-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={L('Rechercher par nom ou référence...', 'Поиск по названию или артикулу...', 'Որոնում...', 'ძიება...')}
            className="w-full rounded-lg bg-[var(--surface-muted)]/60 border border-[var(--border)] pl-9 pr-3 py-2 text-xs text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--primary)]/40"
            {...getNoAutofillProps('catalog-search')}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: L('Tous', 'Все', 'Բոլորը', 'ყველა') },
              { id: 'piece', label: L('Pièces (P)', 'Запчасти (P)', 'Պահեստամաս (P)', 'ნაწილები (P)') },
              { id: 'forfait', label: L('Forfaits (F)', 'Пакеты (F)', 'Փաթեթ (F)', 'პაკეტები (F)') },
              { id: 'labor', label: L('Main d’œuvre (MO)', 'Работы (MO)', 'Աշխատանք (MO)', 'სამუშაო (MO)') },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTypeFilter(tab.id)}
              className={`px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold border transition cursor-pointer ${
                typeFilter === tab.id
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-transparent shadow-sm'
                  : 'bg-[var(--surface-muted)]/50 text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Catalog Table */}
      <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden">
        {filteredItems.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <Layers className="w-8 h-8 text-[var(--muted-foreground)] mx-auto opacity-60" />
            <p className="text-sm font-semibold text-[var(--foreground)]">
              {L('Aucun article dans le catalogue', 'В каталоге пока нет позиций', 'Կատալոգը դատարկ է', 'კატალოგი ცარიელია')}
            </p>
            <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
              {L(
                'Ajoutez vos pièces, forfaits récurrents ou prestations pour les insérer en un clic dans vos documents.',
                'Добавьте запчасти, услуги или готовые пакеты работ для быстрой вставки в сметы и счета.',
                'Ավելացրեք պահեստամասեր կամ ծառայություններ արագ տեղադրման համար։',
                'დაამატეთ ნაწილები და მომსახურებები სწრაფი დამატებისთვის.'
              )}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/40 text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  <th className="py-2.5 px-3">{L('Type', 'Тип', 'Տեսակ', 'ტიპი')}</th>
                  <th className="py-2.5 px-3">{L('Réf', 'Артикул', 'Կոդ', 'კოდი')}</th>
                  <th className="py-2.5 px-3">{L('Désignation', 'Наименование', 'Անվանում', 'დასახელება')}</th>
                  <th className="py-2.5 px-3 text-right">{L('Achat HT', 'Закуп. HT', 'Գնման HT', 'შესყ. HT')}</th>
                  <th className="py-2.5 px-3 text-right">{L('Vente HT', 'Продажа HT', 'Վաճառքի HT', 'გაყიდ. HT')}</th>
                  <th className="py-2.5 px-3 text-right">{L('TVA', 'НДС', 'ԱԱՀ', 'დღგ')}</th>
                  <th className="py-2.5 px-3 text-right">{L('Vente TTC', 'Цена TTC', 'Գին TTC', 'ფასი TTC')}</th>
                  <th className="py-2.5 px-3 text-right">{L('Actions', 'Действия', 'Գործող.', 'მოქმედ.')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)] text-xs">
                {filteredItems.map((item) => {
                  const ttc = computeUnitTtcFromHt(item.salePriceHt, item.vatRate);
                  const badge = getBillingCatalogShortBadge(item.type);
                  const badgeColor =
                    item.type === 'piece'
                      ? 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/30'
                      : item.type === 'labor'
                      ? 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/30'
                      : 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/30';

                  return (
                    <tr
                      key={item.id}
                      data-testid={`catalog-row-${item.id}`}
                      className="hover:bg-[var(--surface-muted)]/30 transition-colors"
                    >
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold ${badgeColor}`}
                        >
                          {item.type === 'piece' ? (
                            <Package className="w-3 h-3" />
                          ) : (
                            <Wrench className="w-3 h-3" />
                          )}
                          <span>{badge}</span>
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px] text-[var(--muted-foreground)]">
                        {item.ref || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-[var(--foreground)]">
                        {item.name}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-[var(--muted-foreground)]">
                        {item.purchasePriceHt !== undefined && item.purchasePriceHt > 0 ? (
                          <SensitiveAmount hidden={hideSensitivePrices}>
                            {formatEuro(item.purchasePriceHt)}
                          </SensitiveAmount>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[var(--foreground)]">
                        {formatEuro(item.salePriceHt)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-[var(--muted-foreground)]">
                        {item.vatRate}%
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-[var(--primary)]">
                        {formatEuro(ttc)}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            aria-label={`${L('Modifier', 'Изменить', 'Խմբագրել', 'შეცვლა')} ${item.name}`}
                            className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {confirmDeleteId === item.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={async () => {
                                  await deleteCatalogItem(item.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2 py-1 rounded bg-red-600 text-white hover:bg-red-500 text-[10px] font-bold cursor-pointer"
                              >
                                {L('Suppr.', 'Удалить', 'Ջնջել', 'წაშლა')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-1.5 py-1 rounded bg-[var(--surface-muted)] text-[var(--foreground)] text-[10px] font-semibold cursor-pointer"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(item.id)}
                              aria-label={`${L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')} ${item.name}`}
                              className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
