import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Eye,
  FileCheck,
  FileText,
  Package,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Purchase,
  PurchaseCategory,
  PurchaseDocument,
  PurchasePaymentMethod,
  Supplier,
  SupplierType,
  Vehicle,
} from '../types/garage';
import {
  buildSyncedExpenseFromPurchase,
  buildVehiclePayloadFromPurchase,
  getPaymentMethodLabel,
  getPurchaseCategoryLabel,
  getSupplierTypeLabel,
  PAYMENT_METHODS,
  PURCHASE_CATEGORIES,
  shouldCreateVehicleForPurchase,
  shouldShowVehicleDocumentsForPurchase,
  shouldSyncExpenseForPurchase,
  validatePurchaseInput,
} from '../utils/suppliers';
import { frenchDateToIso, isoToFrenchDate } from '../utils/frenchCompanyLookup';
import { createPurchase, updatePurchase } from '../services/supplierService';
import {
  createVehicle,
  generateId,
  removeGeneralExpensesBySupplierPurchaseId,
  removeRepairTasksBySupplierPurchaseId,
  upsertGeneralExpenseBySupplierPurchaseId,
} from '../services/garageService';
import { createGarageDocument } from '../services/documentService';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { ThemedSelect } from './ThemedSelect';
import { FrenchDateInput } from './FrenchDateInput';

export interface PurchaseFormDraft {
  supplierId: string;
  category: PurchaseCategory;
  vehicleId: string;
  description: string;
  amount: string;
  date: string;
  dateRaw: string;
  paymentMethod: PurchasePaymentMethod;
  invoiceNumber: string;
  invoiceProofName: string;
  invoiceProofUrl: string;
  vehicleDocuments: PurchaseDocument[];
  newDocLabel: string;
  notes: string;
}

interface PurchaseFormPageProps {
  editingPurchase: Purchase | null;
  presetSupplierId?: string;
  initialDraft?: PurchaseFormDraft | null;
  suppliers: Supplier[];
  vehicles: Vehicle[];
  userId: string;
  activeGarageId: string | null;
  returnTargetLabel?: string;
  onCancel: () => void;
  onSaved: (purchaseId: string, isEdit: boolean) => void;
  onRequestNewSupplier: (draft: PurchaseFormDraft) => void;
  onPreviewDocument?: (doc: { name: string; url: string }) => void;
}

const MAX_ATTACHMENT_BYTES = 400 * 1024; // 400 KB limit for Firestore 1MB document safety

function getTodayDateString(): string {
  return new Date().toISOString().split('T')[0];
}

export function getDefaultCategoryForSupplierType(type: SupplierType): PurchaseCategory {
  switch (type) {
    case 'parts_supplier':
      return 'parts';
    case 'workshop':
      return 'repair';
    case 'transport_company':
      return 'transport';
    case 'auction':
    case 'dealership':
    case 'private_seller':
    default:
      return 'vehicle';
  }
}

export const PurchaseFormPage: React.FC<PurchaseFormPageProps> = ({
  editingPurchase,
  presetSupplierId,
  initialDraft,
  suppliers,
  vehicles,
  userId,
  activeGarageId,
  returnTargetLabel,
  onCancel,
  onSaved,
  onRequestNewSupplier,
  onPreviewDocument,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const rootRef = useRef<HTMLDivElement | null>(null);

  const defaultSupId = useMemo(() => {
    if (initialDraft?.supplierId) return initialDraft.supplierId;
    if (editingPurchase?.supplierId) return editingPurchase.supplierId;
    if (presetSupplierId) return presetSupplierId;
    return suppliers[0]?.id || '';
  }, [initialDraft, editingPurchase, presetSupplierId, suppliers]);

  const defaultSup = suppliers.find((s) => s.id === defaultSupId);
  const initialIsoDate =
    initialDraft?.date ?? editingPurchase?.date ?? getTodayDateString();

  const [purSupplierId, setPurSupplierId] = useState(defaultSupId);
  const [purCategory, setPurCategory] = useState<PurchaseCategory>(
    initialDraft?.category ??
      editingPurchase?.category ??
      (defaultSup ? getDefaultCategoryForSupplierType(defaultSup.type) : 'vehicle')
  );
  const [purVehicleId, setPurVehicleId] = useState(
    initialDraft?.vehicleId ?? editingPurchase?.vehicleId ?? ''
  );
  const [purDescription, setPurDescription] = useState(
    initialDraft?.description ?? editingPurchase?.description ?? ''
  );
  const [purAmount, setPurAmount] = useState(
    initialDraft?.amount ?? (editingPurchase ? String(editingPurchase.amount) : '')
  );
  const [purDate, setPurDate] = useState(initialIsoDate);
  const [purDateRaw, setPurDateRaw] = useState(
    initialDraft?.dateRaw ?? isoToFrenchDate(initialIsoDate)
  );
  const [purPayment, setPurPayment] = useState<PurchasePaymentMethod>(
    initialDraft?.paymentMethod ?? editingPurchase?.paymentMethod ?? 'bank_transfer'
  );
  const [purInvoiceNumber, setPurInvoiceNumber] = useState(
    initialDraft?.invoiceNumber ?? editingPurchase?.invoiceNumber ?? ''
  );
  const [purInvoiceProofName, setPurInvoiceProofName] = useState(
    initialDraft?.invoiceProofName ?? editingPurchase?.invoiceProofName ?? ''
  );
  const [purInvoiceProofUrl, setPurInvoiceProofUrl] = useState(
    initialDraft?.invoiceProofUrl ?? editingPurchase?.invoiceProofUrl ?? ''
  );
  const [purVehicleDocs, setPurVehicleDocs] = useState<PurchaseDocument[]>(
    initialDraft?.vehicleDocuments ?? editingPurchase?.vehicleDocuments ?? []
  );
  const [newDocLabel, setNewDocLabel] = useState(initialDraft?.newDocLabel ?? '');
  const [purNotes, setPurNotes] = useState(
    initialDraft?.notes ?? editingPurchase?.notes ?? ''
  );
  const [purError, setPurError] = useState<string | null>(null);
  const [isSavingPurchase, setIsSavingPurchase] = useState(false);

  const vehicleMap = useMemo(() => new Map(vehicles.map((v) => [v.id, v])), [vehicles]);

  useEffect(() => {
    rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [editingPurchase?.id]);

  const formatValidationError = (codes: string[]): string => {
    const map: Record<string, string> = {
      supplier_required: L(
        'Veuillez sélectionner un fournisseur.',
        'Выберите поставщика.',
        'Ընտրեք մատակարարին։',
        'აირჩიეთ მომწოდებელი.'
      ),
      description_required: L(
        'Veuillez saisir une description.',
        'Укажите описание или автомобиль.',
        'Նշեք նկարագրությունը կամ ավտոմեքենան։',
        'მიუთითეთ აღწერა ან ავტომობილი.'
      ),
      description_too_long: L(
        'Description trop longue (max 240 caractères).',
        'Описание слишком длинное (макс. 240 символов).',
        'Նկարագրությունը չափազանց երկար է (առավելագույնը 240 նիշ)։',
        'აღწერა ძალიან გრძელია (მაქს. 240 სიმბოლო).'
      ),
      invalid_amount: L(
        'Montant invalide (≥ 0).',
        'Введите корректную цену покупки (≥ 0).',
        'Մուտքագրեք գնման ճիշտ գինը (≥ 0)։',
        'შეიყვანეთ შესყიდვის სწორი ფასი (≥ 0).'
      ),
      date_required: L(
        'Veuillez saisir la date d’achat.',
        'Укажите дату закупки.',
        'Նշեք գնման ամսաթիվը։',
        'მიუთითეთ შესყიდვის თარიღი.'
      ),
      invalid_date: L(
        'Date d’achat invalide (format jj.mm.aaaa).',
        'Неверная дата закупки (формат дд.мм.гггг).',
        'Գնման սխալ ամսաթիվ (օր.ամ.տարի)։',
        'შესყიდვის არასწორი თარიღი (დღ.თვ.წელი).'
      ),
      invalid_payment_method: L(
        'Mode de paiement invalide.',
        'Выберите способ оплаты.',
        'Ընտրեք վճարման եղանակը։',
        'აირჩიეთ გადახდის მეთოდი.'
      ),
      invalid_category: L(
        'Catégorie invalide.',
        'Выберите категорию закупки.',
        'Ընտրեք գնման կատեգորիան։',
        'აირჩიეთ შესყიდვის კატեգორია.'
      ),
    };
    return codes.map((c) => map[c] || c).join(' ');
  };

  const buildCurrentDraft = (): PurchaseFormDraft => ({
    supplierId: purSupplierId,
    category: purCategory,
    vehicleId: purVehicleId,
    description: purDescription,
    amount: purAmount,
    date: purDate,
    dateRaw: purDateRaw,
    paymentMethod: purPayment,
    invoiceNumber: purInvoiceNumber,
    invoiceProofName: purInvoiceProofName,
    invoiceProofUrl: purInvoiceProofUrl,
    vehicleDocuments: purVehicleDocs,
    newDocLabel,
    notes: purNotes,
  });

  const handleInvoiceProofFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setPurError(t('fileTooLargeAlert'));
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPurInvoiceProofName(file.name);
        setPurInvoiceProofUrl(reader.result);
        setPurError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleVehicleDocFileAdd = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setPurError(t('fileTooLargeAlert'));
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setPurVehicleDocs((prev) => [
          ...prev,
          {
            id: generateId('pdoc'),
            name: file.name,
            url: reader.result as string,
            date: purDate || getTodayDateString(),
            kind: 'vehicle_doc',
          },
        ]);
        setPurError(null);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAddNamedVehicleDoc = () => {
    const trimmed = newDocLabel.trim();
    if (!trimmed) return;
    setPurVehicleDocs((prev) => [
      ...prev,
      {
        id: generateId('pdoc'),
        name: trimmed,
        url: '',
        date: purDate || getTodayDateString(),
        kind: 'vehicle_doc',
      },
    ]);
    setNewDocLabel('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(purAmount);
    const resolvedIsoDate = purDateRaw.trim()
      ? frenchDateToIso(purDateRaw) || ''
      : purDate;

    const errs = validatePurchaseInput({
      supplierId: purSupplierId,
      category: purCategory,
      description: purDescription,
      amount: Number.isNaN(numericAmount) ? -1 : numericAmount,
      date: resolvedIsoDate,
      dateRaw: purDateRaw,
      paymentMethod: purPayment,
    });
    if (errs.length > 0) {
      setPurError(formatValidationError(errs));
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const chosenSupplier = suppliers.find((s) => s.id === purSupplierId);
    if (!chosenSupplier) {
      setPurError(formatValidationError(['supplier_required']));
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const targetGarageId = activeGarageId || DEFAULT_GARAGE_ID;
    let resolvedVehicleId = purVehicleId ? purVehicleId : undefined;
    const existingLinkedVehicle = resolvedVehicleId ? vehicleMap.get(resolvedVehicleId) : undefined;
    let vehicleLabel = existingLinkedVehicle
      ? `${existingLinkedVehicle.make} ${existingLinkedVehicle.model} (${existingLinkedVehicle.year})`
      : undefined;

    try {
      setIsSavingPurchase(true);
      setPurError(null);

      // 1. Auto-create a Vehicle when acquiring a vehicle without selecting an existing stock lot
      if (shouldCreateVehicleForPurchase(purCategory, resolvedVehicleId)) {
        const vehiclePayload = buildVehiclePayloadFromPurchase({
          userId,
          garageId: targetGarageId,
          supplier: chosenSupplier,
          description: purDescription,
          amount: numericAmount,
          date: resolvedIsoDate,
          vehicleDocuments: purVehicleDocs,
          invoiceProofName: purInvoiceProofName,
          invoiceProofUrl: purInvoiceProofUrl,
        });
        const createdVehicleId = await createVehicle(vehiclePayload);
        if (createdVehicleId) {
          resolvedVehicleId = createdVehicleId;
          vehicleLabel = `${vehiclePayload.make} ${vehiclePayload.model} (${vehiclePayload.year})`;

          // Mirror uploaded documents into central Documents Vault for full traceability
          const docsToMirror: Array<{
            title: string;
            url: string;
            category: 'facture_achat' | 'documents_administratifs';
          }> = [
            ...purVehicleDocs
              .filter((d) => Boolean(d.url))
              .map((d) => ({
                title: d.name,
                url: d.url,
                category: 'documents_administratifs' as const,
              })),
            ...(purInvoiceProofName.trim() && purInvoiceProofUrl
              ? [
                  {
                    title: purInvoiceProofName.trim(),
                    url: purInvoiceProofUrl,
                    category: 'facture_achat' as const,
                  },
                ]
              : []),
          ];

          for (const item of docsToMirror) {
            await createGarageDocument({
              userId,
              garageId: targetGarageId,
              title: item.title,
              category: item.category,
              bindingType: 'vehicle',
              vehicleId: createdVehicleId,
              vehicleLabel,
              fileName: item.title,
              mimeType: item.url.startsWith('data:image/') ? 'image/jpeg' : 'application/pdf',
              fileSize: Math.max(1024, Math.round((item.url.length * 3) / 4)),
              fileUrl: item.url,
              documentDate: resolvedIsoDate || getTodayDateString(),
              notes: `${chosenSupplier.name} — ${purDescription.trim()}`,
            });
          }
        }
      }

      // 2. Persist supplier purchase with final resolved vehicleId & label
      const effectiveVehicleDocs = showVehicleDocsSection ? purVehicleDocs : [];
      let savedPurchaseId = editingPurchase?.id || '';
      if (editingPurchase) {
        await updatePurchase(editingPurchase.id, {
          supplierId: chosenSupplier.id,
          supplierName: chosenSupplier.name,
          supplierType: chosenSupplier.type,
          vehicleId: resolvedVehicleId,
          vehicleLabel,
          category: purCategory,
          description: purDescription.trim(),
          amount: numericAmount,
          date: resolvedIsoDate,
          paymentMethod: purPayment,
          invoiceNumber: purInvoiceNumber.trim() || undefined,
          invoiceProofName: purInvoiceProofName.trim() || undefined,
          invoiceProofUrl: purInvoiceProofUrl || undefined,
          vehicleDocuments: effectiveVehicleDocs,
          notes: purNotes.trim() || undefined,
        });
      } else {
        const created = await createPurchase({
          userId,
          garageId: targetGarageId,
          supplierId: chosenSupplier.id,
          supplierName: chosenSupplier.name,
          supplierType: chosenSupplier.type,
          vehicleId: resolvedVehicleId,
          vehicleLabel,
          category: purCategory,
          description: purDescription.trim(),
          amount: numericAmount,
          date: resolvedIsoDate,
          paymentMethod: purPayment,
          invoiceNumber: purInvoiceNumber.trim() || undefined,
          invoiceProofName: purInvoiceProofName.trim() || undefined,
          invoiceProofUrl: purInvoiceProofUrl || undefined,
          vehicleDocuments: effectiveVehicleDocs,
          notes: purNotes.trim() || undefined,
        });
        savedPurchaseId = created.id;
      }

      // 3. Auto-sync parts/workshop/service purchase into linked vehicle's Expenses (keeping repair checklist price-free)
      if (savedPurchaseId) {
        const shouldSync = shouldSyncExpenseForPurchase(purCategory, resolvedVehicleId);
        const candidateVehicleIds = Array.from(
          new Set(
            [editingPurchase?.vehicleId, resolvedVehicleId].filter((id): id is string =>
              Boolean(id)
            )
          )
        );
        await Promise.all([
          removeRepairTasksBySupplierPurchaseId(savedPurchaseId, {
            candidateVehicleIds,
          }),
          removeGeneralExpensesBySupplierPurchaseId(savedPurchaseId, {
            exceptVehicleId: shouldSync ? resolvedVehicleId : undefined,
            candidateVehicleIds,
          }),
        ]);

        if (shouldSync && resolvedVehicleId) {
          const syncedExpense = buildSyncedExpenseFromPurchase({
            purchaseId: savedPurchaseId,
            garageId: targetGarageId,
            supplierName: chosenSupplier.name,
            category: purCategory,
            description: purDescription,
            amount: numericAmount,
            date: resolvedIsoDate,
            invoiceNumber: purInvoiceNumber,
            invoiceProofUrl: purInvoiceProofUrl,
          });
          await upsertGeneralExpenseBySupplierPurchaseId(resolvedVehicleId, userId, {
            ...syncedExpense,
            supplierPurchaseId: savedPurchaseId,
          });
        }
      }

      onSaved(savedPurchaseId, Boolean(editingPurchase));
    } catch (err) {
      console.error('Save purchase error:', err);
      setPurError(
        L(
          'Erreur lors de l’enregistrement de l’achat.',
          'Ошибка сохранения закупки.',
          'Գնման պահպանման սխալ։',
          'შესყიდვის შენახვის შეცდომა.'
        )
      );
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } finally {
      setIsSavingPurchase(false);
    }
  };

  const pageTitle = editingPurchase ? t('purchaseModalEditTitle') : t('purchaseModalAddTitle');
  const showVehicleDocsSection = shouldShowVehicleDocumentsForPurchase(purCategory, purVehicleId);
  const hasPreviewableInvoice = Boolean(
    purInvoiceProofUrl &&
      (purInvoiceProofUrl.startsWith('data:') || purInvoiceProofUrl.startsWith('http'))
  );

  return (
    <div ref={rootRef} data-testid="purchase-form-page" className="space-y-4 scroll-mt-20">
      {/* Top Back & Breadcrumb Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-2.5 text-xs min-w-0 max-w-full">
          <button
            type="button"
            data-testid="purchase-form-back-btn"
            onClick={onCancel}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]/60 transition cursor-pointer max-w-full min-w-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
            <span className="truncate">
              {returnTargetLabel ||
                L(
                  'Retour aux achats',
                  'Назад к закупкам',
                  'Վերադառնալ գնումներին',
                  'შესყიდვებზე დაბრუნება'
                )}
            </span>
          </button>

          <nav
            aria-label="Breadcrumb"
            className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]"
          >
            <span>{t('suppliersTitle')}</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[var(--foreground)] truncate max-w-[280px]">
              {editingPurchase ? `${pageTitle} · ${editingPurchase.description}` : pageTitle}
            </span>
          </nav>
        </div>
      </div>

      {/* Page Header Card */}
      <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] shrink-0">
            <Package className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--foreground)]">
              {pageTitle}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
              {L(
                'Suivi des acquisitions VO, pièces, réparations et pièces justificatives avec synchronisation stock & P&L',
                'Регистрация закупки авто, запчастей или услуг с автосвязью со складом, ремонтами и себестоимостью',
                'Ավտոմեքենաների, պահեստամասերի և ծառայությունների գնումների հաշվառում',
                'ავტომობილების, ნაწილებისა და სერვისების შესყიდვების აღრიცხვა'
              )}
            </p>
          </div>
        </div>
      </section>

      {purError && (
        <div
          role="alert"
          data-testid="purchase-form-error"
          className="flex items-start gap-2.5 p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-xs font-semibold text-[var(--ag-expense-color)]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{purError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} {...FORM_NO_AUTOFILL_PROPS} className="space-y-4">
        {/* Wide 2-Column Workspace */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN: Supplier, Category, Vehicle Link, Description, Amount, Date, Payment */}
          <div className="xl:col-span-6 space-y-4 min-w-0">
            {/* Section 1: Supplier, Category & Vehicle Link */}
            <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border)]">
                <Package className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  {L(
                    'Fournisseur, catégorie & véhicule',
                    'Поставщик, категория и автомобиль',
                    'Մատակարար, կատեգորիա և մեքենա',
                    'მომწოდებელი, კატეგორია და ავტომობილი'
                  )}
                </h2>
              </div>

              {/* Supplier Selector + Quick-Create */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold text-[var(--secondary-foreground)]">
                    {t('purchaseSupplierLabel')}
                  </label>
                  <button
                    type="button"
                    data-testid="purchase-quick-new-supplier-btn"
                    onClick={() => onRequestNewSupplier(buildCurrentDraft())}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{t('newSupplierBtn')}</span>
                  </button>
                </div>

                {suppliers.length > 0 ? (
                  <ThemedSelect
                    testId="purchase-supplier-select"
                    ariaLabel={t('purchaseSupplierLabel')}
                    value={purSupplierId}
                    onChange={(val) => {
                      setPurSupplierId(val);
                      if (!editingPurchase) {
                        const nextSup = suppliers.find((s) => s.id === val);
                        if (nextSup) {
                          setPurCategory(getDefaultCategoryForSupplierType(nextSup.type));
                        }
                      }
                    }}
                    options={suppliers.map((s) => ({
                      value: s.id,
                      label: `${s.name} (${getSupplierTypeLabel(s.type, lang)})`,
                    }))}
                    triggerClassName="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-xs font-semibold text-[var(--foreground)]"
                  />
                ) : (
                  <div className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--muted-foreground)] flex items-center justify-between gap-2">
                    <span>
                      {L(
                        'Ajoutez d’abord un fournisseur',
                        'Сначала добавьте поставщика',
                        'Նախ ավելացրեք մատակարար',
                        'ჯერ დაამატეთ მომწოდებელი'
                      )}
                    </span>
                    <button
                      type="button"
                      data-testid="purchase-empty-new-supplier-btn"
                      onClick={() => onRequestNewSupplier(buildCurrentDraft())}
                      className="font-bold text-[var(--primary)] hover:underline cursor-pointer shrink-0"
                    >
                      + {t('newSupplierBtn')}
                    </button>
                  </div>
                )}
              </div>

              {/* Category + Vehicle Row */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-end">
                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                    {t('purchaseCategoryLabel')}
                  </label>
                  <ThemedSelect
                    testId="purchase-category-select"
                    ariaLabel={t('purchaseCategoryLabel')}
                    value={purCategory}
                    onChange={(val) => setPurCategory(val as PurchaseCategory)}
                    options={PURCHASE_CATEGORIES.map((c) => ({
                      value: c.id,
                      label: getPurchaseCategoryLabel(c.id, lang),
                    }))}
                    triggerClassName="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-xs font-semibold text-[var(--foreground)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                    {t('purchaseVehicleLabel')}
                  </label>
                  <ThemedSelect
                    testId="purchase-vehicle-select"
                    ariaLabel={t('purchaseVehicleLabel')}
                    value={purVehicleId}
                    onChange={(val) => {
                      setPurVehicleId(val);
                      if (val && !purDescription.trim()) {
                        const v = vehicleMap.get(val);
                        if (v) {
                          setPurDescription(`${v.make} ${v.model} ${v.year}`);
                          if (purCategory === 'vehicle' && !purAmount) {
                            setPurAmount(String(v.purchasePrice || ''));
                          }
                        }
                      }
                    }}
                    options={[
                      { value: '', label: t('purchaseNoVehicle') },
                      ...vehicles.map((v) => ({
                        value: v.id,
                        label: `${v.make} ${v.model} (${v.year})${
                          v.registrationNumber ? ` · ${v.registrationNumber}` : ''
                        }`,
                      })),
                    ]}
                    triggerClassName="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-xs font-semibold text-[var(--foreground)]"
                  />
                </div>
              </div>

              {/* Auto-creation / Auto-sync contextual hints */}
              {shouldCreateVehicleForPurchase(purCategory, purVehicleId) && (
                <div
                  data-testid="purchase-auto-vehicle-hint"
                  className="p-3 rounded-xl bg-[var(--ag-profit-color)]/10 border border-[var(--ag-profit-color)]/25 text-xs text-[var(--ag-profit-color)] flex items-start gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {L(
                      'Un nouveau véhicule en statut « Préparation » sera créé automatiquement dans le parc avec ses documents.',
                      'Автомобиль в статусе «Подготовка» и его документы будут созданы в парке автоматически.',
                      'Նոր մեքենան «Նախապատրաստում» կարգավիճակով և փաստաթղթերով կստեղծվի ավտոմատ։',
                      'ახალი ავტომობილი „მომზადების“ სტატუსით და მისი დოკუმენტები ავტომატურად შეიქმნება.'
                    )}
                  </span>
                </div>
              )}

              {shouldSyncExpenseForPurchase(purCategory, purVehicleId) && (
                <div
                  data-testid="purchase-auto-repair-hint"
                  className="p-3 rounded-xl bg-[var(--ag-info-color)]/10 border border-[var(--ag-info-color)]/25 text-xs text-[var(--ag-info-color)] flex items-start gap-2"
                >
                  <CreditCard className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    {L(
                      'Cette dépense sera enregistrée dans les frais du véhicule et recalculera son coût de revient & P&L.',
                      'Расход автоматически добавится во вкладку «Расходы» автомобиля и пересчитает его себестоимость (без дублирования в чек-листе).',
                      'Այս ծախսը ավտոմատ կավելանա մեքենայի «Ծախսեր» բաժնում և կվերահաշվարկի ինքնարժեքը։',
                      'ეს ხარჯი ავტომატურად დაემატება ავტომობილის ხარჯებში და გადაითვლის თვითღირებულებას.'
                    )}
                  </span>
                </div>
              )}

              {/* Description / Position */}
              <div>
                <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                  {t('purchaseDescLabel')}
                </label>
                <input
                  type="text"
                  data-testid="purchase-desc-input"
                  {...getNoAutofillProps('purchase-desc', 'standard')}
                  value={purDescription}
                  onChange={(e) => setPurDescription(e.target.value)}
                  placeholder={L(
                    'Ex. BMW 320d Touring — Lot #112 ou Kit freinage',
                    'Напр. BMW 320d Touring — лот №112 или комплект тормозов',
                    'Օրինակ՝ BMW 320d Touring կամ արգելակման հավաքածու',
                    'მაგ. BMW 320d Touring — ლოტი #112 ან სამუხრუჭე კომპლექტი'
                  )}
                  className="w-full px-3 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>
            </section>

            {/* Section 2: Financials, Date & Payment */}
            <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-4">
              <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border)]">
                <CreditCard className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  {L(
                    'Montant, date & paiement',
                    'Сумма, дата и оплата',
                    'Գումար, ամսաթիվ և վճարում',
                    'თანხა, თარიღი და გადახდა'
                  )}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                    {t('purchaseAmountLabel')}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    data-testid="purchase-amount-input"
                    {...getNoAutofillProps('purchase-amount', 'standard')}
                    value={purAmount}
                    onChange={(e) => setPurAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-bold tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                    {L(
                      'Date d’achat (jj.mm.aaaa) *',
                      'Дата закупки (дд.мм.гггг) *',
                      'Գնման ամսաթիվ (օր.ամ.տարի) *',
                      'შესყიდვის თარიღი (დღ.თვ.წელი) *'
                    )}
                  </label>
                  <FrenchDateInput
                    testId="purchase-date-input"
                    fieldKey="purchase-date"
                    value={purDate}
                    onChange={(iso) => setPurDate(iso)}
                    onRawInputChange={(raw) => setPurDateRaw(raw)}
                    className="w-full pl-3 pr-9 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                    {t('purchasePaymentLabel')}
                  </label>
                  <ThemedSelect
                    testId="purchase-payment-select"
                    ariaLabel={t('purchasePaymentLabel')}
                    value={purPayment}
                    onChange={(val) => setPurPayment(val as PurchasePaymentMethod)}
                    options={PAYMENT_METHODS.map((pm) => ({
                      value: pm.id,
                      label: getPaymentMethodLabel(pm.id, lang),
                    }))}
                    triggerClassName="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 py-2.5 text-xs font-semibold text-[var(--foreground)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                    {t('purchaseInvoiceNumLabel')}
                  </label>
                  <input
                    type="text"
                    data-testid="purchase-invoice-input"
                    {...getNoAutofillProps('purchase-invoice-num', 'sensitive')}
                    value={purInvoiceNumber}
                    onChange={(e) => setPurInvoiceNumber(e.target.value)}
                    placeholder="FACT-2026-001"
                    className="w-full px-3 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* RIGHT COLUMN: Invoice Proof, Vehicle Documents & Notes */}
          <div className="xl:col-span-6 space-y-4 min-w-0">
            {/* Section 3: Invoice Proof Upload / Filename */}
            <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--border)]">
                <div className="flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <h2 className="text-sm font-bold text-[var(--foreground)]">
                    {t('purchaseInvoiceProofLabel')}
                  </h2>
                </div>
                {hasPreviewableInvoice && onPreviewDocument && (
                  <button
                    type="button"
                    data-testid="purchase-preview-invoice-btn"
                    onClick={() =>
                      onPreviewDocument({
                        name: purInvoiceProofName || 'Facture',
                        url: purInvoiceProofUrl,
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{L('Aperçu', 'Просмотр', 'Դիտել', 'ნახვა')}</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition cursor-pointer shrink-0">
                  <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>{t('purchaseUploadProof')}</span>
                  <input
                    type="file"
                    data-testid="purchase-invoice-file-input"
                    accept="image/*,.pdf"
                    autoComplete="off"
                    onChange={handleInvoiceProofFileChange}
                    className="sr-only"
                  />
                </label>

                <input
                  type="text"
                  data-testid="purchase-invoice-proof-name-input"
                  {...getNoAutofillProps('purchase-invoice-proof-name', 'sensitive')}
                  value={purInvoiceProofName}
                  onChange={(e) => setPurInvoiceProofName(e.target.value)}
                  placeholder={L(
                    'Ou nom du justificatif / reçu...',
                    'Или название файла / чека...',
                    'Կամ անդորրագրի / ֆայլի անվանումը...',
                    'ან ქვითრის / ფაილის სახელი...'
                  )}
                  className="flex-1 min-w-0 basis-[180px] px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />

                {purInvoiceProofName && (
                  <button
                    type="button"
                    data-testid="purchase-clear-invoice-proof-btn"
                    onClick={() => {
                      setPurInvoiceProofName('');
                      setPurInvoiceProofUrl('');
                    }}
                    className="p-2 rounded-xl text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 border border-[var(--border)] transition cursor-pointer"
                    aria-label={t('deleteTooltip')}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <p className="text-[11px] text-[var(--muted-foreground)]">
                {L(
                  'Formats acceptés : PDF ou image (max 400 Ko), ou saisissez simplement la référence du reçu.',
                  'Поддерживаются PDF и фото (до 400 КБ), либо можно вручную указать название счёта/чека.',
                  'Թույլատրվում է PDF կամ նկար (մինչև 400 ԿԲ), կամ նշեք ֆայլի անվանումը։',
                  'დასაშვებია PDF ან ფოტო (400 KB-მდე), ან მიუთითეთ ფაილის სახელი.'
                )}
              </p>
            </section>

            {/* Section 4: Vehicle Documents Builder (only for vehicle purchases or linked vehicle) */}
            {showVehicleDocsSection && (
              <section
                data-testid="purchase-vehicle-docs-section"
                className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3.5"
              >
                <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border)]">
                  <FileText className="w-4 h-4 text-[var(--primary)] shrink-0" />
                  <h2 className="text-sm font-bold text-[var(--foreground)]">
                    {t('purchaseVehicleDocsLabel')}
                  </h2>
                </div>

                <div className="space-y-2.5 min-w-0">
                  <div>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[var(--primary)]" />
                      <span>{t('purchaseAddVehicleDocFile')}</span>
                      <input
                        type="file"
                        data-testid="purchase-vehicle-doc-file-input"
                        accept="image/*,.pdf"
                        autoComplete="off"
                        onChange={handleVehicleDocFileAdd}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  <div className="flex items-center gap-2 min-w-0">
                    <input
                      type="text"
                      data-testid="purchase-doc-name-input"
                      {...getNoAutofillProps('purchase-doc-name', 'sensitive')}
                      value={newDocLabel}
                      onChange={(e) => setNewDocLabel(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddNamedVehicleDoc();
                        }
                      }}
                      placeholder={t('purchaseAddVehicleDocPlaceholder')}
                      className="flex-1 min-w-0 w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                    <button
                      type="button"
                      data-testid="purchase-add-doc-btn"
                      onClick={handleAddNamedVehicleDoc}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] hover:opacity-90 cursor-pointer shrink-0"
                    >
                      {t('purchaseAddDocBtn')}
                    </button>
                  </div>
                </div>

                {purVehicleDocs.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {purVehicleDocs.map((docItem) => {
                      const hasFile = Boolean(
                        docItem.url &&
                          (docItem.url.startsWith('data:') || docItem.url.startsWith('http'))
                      );
                      return (
                        <div
                          key={docItem.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <FileText className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                            <span className="truncate text-[var(--foreground)] font-medium">
                              {docItem.name}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {hasFile && onPreviewDocument && (
                              <button
                                type="button"
                                onClick={() =>
                                  onPreviewDocument({ name: docItem.name, url: docItem.url })
                                }
                                aria-label={docItem.name}
                                className="p-1 text-[var(--primary)] hover:opacity-80 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setPurVehicleDocs((prev) =>
                                  prev.filter((d) => d.id !== docItem.id)
                                )
                              }
                              aria-label={`${t('deleteTooltip')} ${docItem.name}`}
                              className="p-1 text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* Section 5: Notes */}
            <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-2.5">
              <label className="block text-xs font-bold text-[var(--secondary-foreground)]">
                {L('Notes / observations', 'Заметки и примечания', 'Նշումներ', 'შენიშვნები')}
              </label>
              <textarea
                rows={3}
                data-testid="purchase-notes-input"
                {...getNoAutofillProps('purchase-notes', 'sensitive')}
                value={purNotes}
                onChange={(e) => setPurNotes(e.target.value)}
                placeholder={L(
                  'Conditions de livraison, remarques sur le lot, numéro de dossier...',
                  'Условия доставки, номер лота, комментарии по сделке...',
                  'Առաքման պայմաններ կամ լրացուցիչ մեկնաբանություններ...',
                  'მიწოდების პირობები ან დამატებითი შენიშვნები...'
                )}
                className="w-full px-3 py-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
              />
            </section>
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div
          data-testid="purchase-form-action-bar"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:px-5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)] shadow-sm"
        >
          <div className="text-xs text-[var(--muted-foreground)]">
            {L(
              'Les champs marqués * sont obligatoires.',
              'Поля со звёздочкой * обязательны для заполнения.',
              '*-ով նշված դաշտերը պարտադիր են։',
              '*-ით მონიშნული ველები სავალდებულოა.'
            )}
          </div>
          <div className="flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              data-testid="purchase-form-cancel-btn"
              onClick={onCancel}
              className="px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 transition cursor-pointer"
            >
              {t('cancelBtn')}
            </button>
            <button
              type="submit"
              data-testid="save-purchase-btn"
              disabled={isSavingPurchase}
              className="px-5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-60"
            >
              {isSavingPurchase
                ? L('Enregistrement...', 'Сохранение...', 'Պահպանում...', 'შენახვა...')
                : editingPurchase
                ? t('savePurchaseBtn')
                : L(
                    'Enregistrer l’achat',
                    'Оформить закупку',
                    'Գրանցել գնումը',
                    'შესყიდვის გაფორმება'
                  )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
