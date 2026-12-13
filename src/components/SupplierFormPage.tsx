import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  ChevronDown,
  ChevronUp,
  Globe,
  HelpCircle,
  IdCard,
  Loader2,
  MapPin,
  Search,
  ShieldCheck,
  User,
} from 'lucide-react';
import {
  ProfessionalOrigin,
  Supplier,
  SupplierCivility,
  SupplierIdentityDocType,
  SupplierMode,
  SupplierType,
} from '../types/garage';
import {
  getIdentityDocTypeLabel,
  getSupplierCivilityLabel,
  getSupplierTypeLabel,
  hasSupplierIdentityDetails,
  IDENTITY_DOC_TYPES,
  inferSupplierMode,
  SUPPLIER_TYPES,
  validateSupplierInput,
} from '../utils/suppliers';
import {
  FrenchCompanySearchResult,
  isoToFrenchDate,
  searchFrenchCompanies,
} from '../utils/frenchCompanyLookup';
import { createSupplier, updateSupplier } from '../services/supplierService';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { ThemedSelect } from './ThemedSelect';
import { FrenchDateInput } from './FrenchDateInput';

interface SupplierFormPageProps {
  editingSupplier: Supplier | null;
  userId: string;
  activeGarageId: string | null;
  returnTargetLabel?: string;
  onCancel: () => void;
  onSaved: (supplier: Supplier, isEdit: boolean) => void;
}

function parseLegacyIndividualName(supplier: Supplier): { firstName: string; lastName: string } {
  let firstName = supplier.firstName || '';
  let lastName = supplier.lastName || '';
  if (!firstName && !lastName && supplier.name) {
    const cleaned = supplier.name
      .replace(/\(Particulier\)/gi, '')
      .replace(/^(M\.|Mme|Mr)\s+/i, '')
      .trim();
    const parts = cleaned.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      firstName = parts[0];
      lastName = parts.slice(1).join(' ');
    } else if (parts.length === 1) {
      lastName = parts[0];
    }
  }
  return { firstName, lastName };
}

export const SupplierFormPage: React.FC<SupplierFormPageProps> = ({
  editingSupplier,
  userId,
  activeGarageId,
  returnTargetLabel,
  onCancel,
  onSaved,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const rootRef = useRef<HTMLDivElement | null>(null);

  const initialMode: SupplierMode = editingSupplier
    ? inferSupplierMode(editingSupplier)
    : 'individual';

  const initialOrigin: ProfessionalOrigin = editingSupplier
    ? editingSupplier.professionalOrigin ||
      (editingSupplier.country &&
      editingSupplier.country.trim().toLowerCase() !== 'france' &&
      editingSupplier.country.trim().toLowerCase() !== 'франция'
        ? 'foreign'
        : 'french')
    : 'french';

  const initialPersonNames =
    editingSupplier && initialMode === 'individual'
      ? parseLegacyIndividualName(editingSupplier)
      : { firstName: editingSupplier?.firstName || '', lastName: editingSupplier?.lastName || '' };

  const [supMode, setSupMode] = useState<SupplierMode>(initialMode);
  const [supProfOrigin, setSupProfOrigin] = useState<ProfessionalOrigin>(initialOrigin);
  const [supName, setSupName] = useState(editingSupplier?.name || '');
  const [supType, setSupType] = useState<SupplierType>(
    editingSupplier?.type || 'private_seller'
  );
  const [supContact, setSupContact] = useState(editingSupplier?.contactPerson || '');
  const [supPhone, setSupPhone] = useState(editingSupplier?.phone || '');
  const [supEmail, setSupEmail] = useState(editingSupplier?.email || '');
  const [supCity, setSupCity] = useState(editingSupplier?.city || '');
  const [supPostalCode, setSupPostalCode] = useState(editingSupplier?.postalCode || '');
  const [supCountry, setSupCountry] = useState(editingSupplier?.country || 'France');
  const [supAddress, setSupAddress] = useState(editingSupplier?.address || '');
  const [supSiret, setSupSiret] = useState(editingSupplier?.siret || '');
  const [supVatNumber, setSupVatNumber] = useState(editingSupplier?.vatNumber || '');
  const [supNotes, setSupNotes] = useState(editingSupplier?.notes || '');
  const [supCivility, setSupCivility] = useState<SupplierCivility>(
    editingSupplier?.civility || ''
  );
  const [supLastName, setSupLastName] = useState(initialPersonNames.lastName);
  const [supFirstName, setSupFirstName] = useState(initialPersonNames.firstName);
  const [supProfession, setSupProfession] = useState(
    editingSupplier?.professionOrQuality || (initialMode === 'individual' ? 'Particulier' : '')
  );
  const [supIdDocType, setSupIdDocType] = useState<SupplierIdentityDocType | ''>(
    (editingSupplier?.identityDocType as SupplierIdentityDocType) || ''
  );
  const [supIdDocNumber, setSupIdDocNumber] = useState(
    editingSupplier?.identityDocNumber || ''
  );
  const [supIdDocIssueDate, setSupIdDocIssueDate] = useState(
    editingSupplier?.identityDocIssueDate || ''
  );
  const [supIdDocIssueDateRaw, setSupIdDocIssueDateRaw] = useState(
    isoToFrenchDate(editingSupplier?.identityDocIssueDate)
  );
  const [supIdDocIssuer, setSupIdDocIssuer] = useState(
    editingSupplier?.identityDocIssuer || ''
  );
  const [supRepLastName, setSupRepLastName] = useState(editingSupplier?.repLastName || '');
  const [supRepFirstName, setSupRepFirstName] = useState(editingSupplier?.repFirstName || '');
  const [supRepAddress, setSupRepAddress] = useState(editingSupplier?.repAddress || '');
  const [supIsConsignor, setSupIsConsignor] = useState(
    Boolean(editingSupplier?.isConsignor)
  );

  const [showR321Info, setShowR321Info] = useState(false);
  const [showRepSection, setShowRepSection] = useState(
    Boolean(
      editingSupplier &&
        initialMode === 'professional' &&
        (editingSupplier.repLastName ||
          editingSupplier.repFirstName ||
          editingSupplier.repAddress ||
          editingSupplier.professionOrQuality ||
          hasSupplierIdentityDetails(editingSupplier))
    )
  );

  const [companySearchQuery, setCompanySearchQuery] = useState('');
  const [companySearchResults, setCompanySearchResults] = useState<FrenchCompanySearchResult[]>([]);
  const [isSearchingCompany, setIsSearchingCompany] = useState(false);
  const [companySearchError, setCompanySearchError] = useState<string | null>(null);
  const [hasSearchedCompany, setHasSearchedCompany] = useState(false);

  const [supError, setSupError] = useState<string | null>(null);
  const [isSavingSupplier, setIsSavingSupplier] = useState(false);

  useEffect(() => {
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
  }, [editingSupplier?.id]);

  const resetCompanySearchState = () => {
    setCompanySearchQuery('');
    setCompanySearchResults([]);
    setIsSearchingCompany(false);
    setCompanySearchError(null);
    setHasSearchedCompany(false);
  };

  const handleSwitchSupplierMode = (nextMode: SupplierMode) => {
    setSupMode(nextMode);
    setSupError(null);
    if (nextMode === 'individual') {
      setSupType('private_seller');
      if (!supProfession.trim()) {
        setSupProfession('Particulier');
      }
      resetCompanySearchState();
    } else {
      if (supType === 'private_seller') {
        setSupType('dealership');
      }
      if (supProfession.trim() === 'Particulier') {
        setSupProfession('');
      }
    }
  };

  const handleSearchFrenchCompany = async (queryOverride?: string) => {
    const query = (
      queryOverride !== undefined ? queryOverride : companySearchQuery || supName || supSiret
    ).trim();
    if (query.length < 2) {
      setCompanySearchError(
        L(
          'Saisissez au moins 2 caractères ou un SIRET.',
          'Введите минимум 2 символа названия или SIRET.',
          'Մուտքագրեք առնվազն 2 նիշ կամ SIRET։',
          'შეიყვანეთ მინიმუმ 2 სიმბოლო ან SIRET.'
        )
      );
      return;
    }
    try {
      setIsSearchingCompany(true);
      setCompanySearchError(null);
      setHasSearchedCompany(true);
      const results = await searchFrenchCompanies(query);
      setCompanySearchResults(results);
    } catch (err) {
      console.error('API Gouv lookup error:', err);
      setCompanySearchResults([]);
      setCompanySearchError(
        L(
          'Recherche API Gouv indisponible pour le moment. Saisissez les champs manuellement.',
          'Поиск API Gouv временно недоступен — заполните поля вручную.',
          'API Gouv որոնումը ժամանակավորապես անհասանելի է։ Լրացրեք դաշտերը ձեռքով։',
          'API Gouv ძიება დროებით მიუწვდომელია — შეავსეთ ველები ხელით.'
        )
      );
    } finally {
      setIsSearchingCompany(false);
    }
  };

  const handleSelectFrenchCompanyResult = (item: FrenchCompanySearchResult) => {
    setSupName(item.name);
    if (item.siret) setSupSiret(item.siret);
    if (item.address) setSupAddress(item.address);
    if (item.postalCode) setSupPostalCode(item.postalCode);
    if (item.city) setSupCity(item.city);
    setSupCountry('France');
    if (item.repLastName && !supRepLastName.trim()) setSupRepLastName(item.repLastName);
    if (item.repFirstName && !supRepFirstName.trim()) setSupRepFirstName(item.repFirstName);
    if (item.repRole && !supProfession.trim()) setSupProfession(item.repRole);
    setCompanySearchQuery(item.name);
    setCompanySearchResults([]);
    setHasSearchedCompany(false);
    setCompanySearchError(null);
  };

  const formatValidationError = (codes: string[]): string => {
    const map: Record<string, string> = {
      civility_required: L(
        'Veuillez sélectionner la civilité (M. / Mme).',
        'Выберите обращение (Г-н M. / Г-жа Mme).',
        'Ընտրեք դիմելաձևը (M. / Mme)։',
        'აირჩიეთ მიმართვა (M. / Mme).'
      ),
      lastname_required: L(
        'Veuillez saisir le nom de famille.',
        'Укажите фамилию.',
        'Նշեք ազգանունը։',
        'მიუთითეთ გვარი.'
      ),
      firstname_required: L(
        'Veuillez saisir le prénom.',
        'Укажите имя.',
        'Նշեք անունը։',
        'მიუთითეთ სახელი.'
      ),
      name_required: L(
        'Veuillez saisir le nom ou la raison sociale du fournisseur.',
        'Укажите название компании или имя поставщика.',
        'Նշեք մատակարարի անունը կամ կազմակերպության անվանումը։',
        'მიუთითეთ კომპანიის დასახელება ან მომწოდებლის სახელი.'
      ),
      name_too_long: L(
        'Nom trop long (max 120 caractères).',
        'Название поставщика слишком длинное (макс. 120 символов).',
        'Անվանումը չափազանց երկար է (առավելագույնը 120 նիշ)։',
        'სახელი ძალიან გრძელია (მაქს. 120 სიმბოლო).'
      ),
      invalid_type: L(
        'Type de fournisseur invalide.',
        'Выберите корректную категорию поставщика.',
        'Ընտրեք մատակարարի ճիշտ կատեգորիան։',
        'აირჩიეთ მომწოდებლის სწორი კատეგორია.'
      ),
      address_required: L(
        'Veuillez saisir l’adresse.',
        'Укажите адрес.',
        'Նշեք հասցեն։',
        'მიუთითეთ მისამართი.'
      ),
      postal_code_required: L(
        'Veuillez saisir le code postal.',
        'Укажите почтовый индекс.',
        'Նշեք փոստային ինդեքսը։',
        'მიუთითეთ საფოსტო ინდექსი.'
      ),
      city_required: L(
        'Veuillez saisir la ville.',
        'Укажите город.',
        'Նշեք քաղաքը։',
        'მიუთითეთ ქალაქი.'
      ),
      invalid_issue_date: L(
        'Date de délivrance invalide (format jj.mm.aaaa).',
        'Неверная дата выдачи документа (формат дд.мм.гггг).',
        'Փաստաթղթի տրման սխալ ամսաթիվ (օր.ամ.տարի)։',
        'დოკუმენტის გაცემის არასწორი თარიღი (დღ.თვ.წელი).'
      ),
      invalid_email: L(
        'Format d’email invalide.',
        'Неверный формат email.',
        'Էլ. փոստի սխալ ձևաչափ։',
        'ელფოსტის არასწორი ფორმატი.'
      ),
    };
    return codes.map((c) => map[c] || c).join(' ');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const resolvedName =
      supMode === 'individual'
        ? [supFirstName.trim(), supLastName.trim()].filter(Boolean).join(' ')
        : supName.trim();

    const resolvedRepContact = [supRepFirstName.trim(), supRepLastName.trim()]
      .filter(Boolean)
      .join(' ');
    const resolvedContactPerson =
      supMode === 'professional'
        ? resolvedRepContact || supContact.trim()
        : supContact.trim();

    const errs = validateSupplierInput({
      name: resolvedName,
      type: supType,
      supplierMode: supMode,
      civility: supCivility,
      firstName: supFirstName,
      lastName: supLastName,
      contactPerson: resolvedContactPerson,
      phone: supPhone,
      email: supEmail,
      city: supCity,
      postalCode: supPostalCode,
      address: supAddress,
      siret: supSiret,
      notes: supNotes,
      identityDocIssueDateRaw: supIdDocIssueDateRaw,
      requireFullFormFields: true,
    });
    if (errs.length > 0) {
      setSupError(formatValidationError(errs));
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    const resolvedProfession =
      supProfession.trim() || (supMode === 'individual' ? 'Particulier' : '');
    const resolvedCountry = supCountry.trim() || 'France';

    try {
      setIsSavingSupplier(true);
      setSupError(null);
      if (editingSupplier) {
        const updates: Partial<Supplier> = {
          name: resolvedName,
          type: supType,
          supplierMode: supMode,
          professionalOrigin: supMode === 'professional' ? supProfOrigin : undefined,
          contactPerson: resolvedContactPerson,
          phone: supPhone.trim(),
          email: supEmail.trim(),
          city: supCity.trim(),
          postalCode: supPostalCode.trim(),
          country: resolvedCountry,
          address: supAddress.trim(),
          siret: supMode === 'professional' && supProfOrigin === 'french' ? supSiret.trim() : '',
          vatNumber:
            supMode === 'professional' && supProfOrigin === 'foreign' ? supVatNumber.trim() : '',
          notes: supNotes.trim(),
          civility: supMode === 'individual' ? supCivility : '',
          lastName: supMode === 'individual' ? supLastName.trim() : '',
          firstName: supMode === 'individual' ? supFirstName.trim() : '',
          professionOrQuality: resolvedProfession,
          identityDocType: supIdDocType,
          identityDocNumber: supIdDocNumber.trim(),
          identityDocIssueDate: supIdDocIssueDate.trim(),
          identityDocIssuer: supIdDocIssuer.trim(),
          repLastName: supMode === 'professional' ? supRepLastName.trim() : '',
          repFirstName: supMode === 'professional' ? supRepFirstName.trim() : '',
          repAddress: supMode === 'professional' ? supRepAddress.trim() : '',
          isConsignor: supIsConsignor,
        };
        await updateSupplier(editingSupplier.id, updates);
        onSaved({ ...editingSupplier, ...updates }, true);
      } else {
        const created = await createSupplier({
          userId,
          garageId: activeGarageId || DEFAULT_GARAGE_ID,
          name: resolvedName,
          type: supType,
          supplierMode: supMode,
          professionalOrigin: supMode === 'professional' ? supProfOrigin : undefined,
          contactPerson: resolvedContactPerson || undefined,
          phone: supPhone.trim() || undefined,
          email: supEmail.trim() || undefined,
          city: supCity.trim() || undefined,
          postalCode: supPostalCode.trim() || undefined,
          country: resolvedCountry || undefined,
          address: supAddress.trim() || undefined,
          siret:
            supMode === 'professional' && supProfOrigin === 'french'
              ? supSiret.trim() || undefined
              : undefined,
          vatNumber:
            supMode === 'professional' && supProfOrigin === 'foreign'
              ? supVatNumber.trim() || undefined
              : undefined,
          notes: supNotes.trim() || undefined,
          civility: supMode === 'individual' ? supCivility || undefined : undefined,
          lastName: supMode === 'individual' ? supLastName.trim() || undefined : undefined,
          firstName: supMode === 'individual' ? supFirstName.trim() || undefined : undefined,
          professionOrQuality: resolvedProfession || undefined,
          identityDocType: supIdDocType || undefined,
          identityDocNumber: supIdDocNumber.trim() || undefined,
          identityDocIssueDate: supIdDocIssueDate.trim() || undefined,
          identityDocIssuer: supIdDocIssuer.trim() || undefined,
          repLastName: supMode === 'professional' ? supRepLastName.trim() || undefined : undefined,
          repFirstName: supMode === 'professional' ? supRepFirstName.trim() || undefined : undefined,
          repAddress: supMode === 'professional' ? supRepAddress.trim() || undefined : undefined,
          isConsignor: supIsConsignor || undefined,
        });
        onSaved(created, false);
      }
    } catch (err) {
      console.error('Save supplier error:', err);
      setSupError(
        L(
          'Erreur lors de l’enregistrement.',
          'Ошибка сохранения поставщика.',
          'Մատակարարի պահպանման սխալ։',
          'მომწოდებლის შენახვის შეცდომა.'
        )
      );
    } finally {
      setIsSavingSupplier(false);
    }
  };

  const pageTitle = editingSupplier ? t('supplierModalEditTitle') : t('supplierModalAddTitle');

  return (
    <div ref={rootRef} data-testid="supplier-form-page" className="space-y-4">
      {/* Top Breadcrumb & Back Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <button
            type="button"
            data-testid="supplier-form-back-btn"
            onClick={onCancel}
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--card)] border border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]/60 transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[var(--primary)]" />
            <span>
              {returnTargetLabel ||
                L(
                  'Retour aux fournisseurs',
                  'Назад к поставщикам',
                  'Վերադառնալ մատակարարներին',
                  'მომწოდებლებთან დაბრუნება'
                )}
            </span>
          </button>

          <nav
            aria-label="Breadcrumb"
            className="hidden sm:flex items-center gap-1.5 text-xs text-[var(--muted-foreground)]"
          >
            <span>{t('suppliersTitle')}</span>
            <span aria-hidden="true">/</span>
            <span className="font-semibold text-[var(--foreground)] truncate max-w-[260px]">
              {editingSupplier ? editingSupplier.name : pageTitle}
            </span>
          </nav>
        </div>
      </div>

      {/* Page Header Card */}
      <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 flex items-center justify-center text-[var(--primary)] shrink-0">
            {supMode === 'individual' ? (
              <User className="w-5 h-5" />
            ) : (
              <Building2 className="w-5 h-5" />
            )}
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight text-[var(--foreground)]">
              {pageTitle}
            </h1>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
              {L(
                'Fiche fournisseur conforme Livre de police (art. R321-3) et suivi des canaux',
                'Карточка поставщика для автобизнеса во Франции (Livre de police, ст. R321-3) и аналитики каналов',
                'Մատակարարի քարտ (Livre de police, հոդված R321-3)',
                'მომწოდებლის ბარათი (Livre de police, მუხლი R321-3)'
              )}
            </p>
          </div>
        </div>
      </section>

      {supError && (
        <div
          role="alert"
          data-testid="supplier-form-error"
          className="flex items-start gap-2.5 p-3.5 rounded-[var(--ag-card-radius)] bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-xs font-semibold text-[var(--ag-expense-color)]"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{supError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} {...FORM_NO_AUTOFILL_PROPS} className="space-y-4">
        {/* Mode Switcher + Channel Category (Full-width structured card) */}
        <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
          <div className="lg:col-span-7 space-y-1.5">
            <span className="block text-xs font-bold text-[var(--secondary-foreground)]">
              {L('Type de fournisseur', 'Тип поставщика', 'Մատակարարի տեսակ', 'მომწოდებლის ტიპი')}
            </span>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="supplier-mode-individual-btn"
                aria-pressed={supMode === 'individual'}
                onClick={() => handleSwitchSupplierMode('individual')}
                className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition cursor-pointer ${
                  supMode === 'individual'
                    ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] shadow-sm'
                    : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/40'
                }`}
              >
                <User className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {L('Particulier', 'Частное лицо', 'Ֆիզիկական անձ', 'ფიზიკური პირი')}
                  {lang !== 'fr' && (
                    <span className="hidden sm:inline font-medium opacity-75"> (Particulier)</span>
                  )}
                </span>
              </button>

              <button
                type="button"
                data-testid="supplier-mode-professional-btn"
                aria-pressed={supMode === 'professional'}
                onClick={() => handleSwitchSupplierMode('professional')}
                className={`flex items-center justify-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-bold transition cursor-pointer ${
                  supMode === 'professional'
                    ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)] shadow-sm'
                    : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/40'
                }`}
              >
                <Building2 className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {L('Professionnel', 'Профессионал', 'Ընկերություն', 'პროფესიონალი')}
                  {lang !== 'fr' && (
                    <span className="hidden sm:inline font-medium opacity-75"> (Pro)</span>
                  )}
                </span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5">
            <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
              {L(
                'Catégorie de fournisseur (analytique canaux)',
                'Категория поставщика (для аналитики каналов)',
                'Մատակարարի կատեգորիա (վերլուծության համար)',
                'მომწოდებლის კატეგორია (ანალიტიკისთვის)'
              )}
            </label>
            <ThemedSelect
              testId="supplier-type-select"
              ariaLabel={t('supplierTypeLabel')}
              value={supType}
              onChange={(val) => {
                const next = val as SupplierType;
                setSupType(next);
                if (next === 'private_seller' && supMode !== 'individual') {
                  handleSwitchSupplierMode('individual');
                } else if (next !== 'private_seller' && supMode === 'individual') {
                  handleSwitchSupplierMode('professional');
                }
              }}
              options={SUPPLIER_TYPES.map((st) => ({
                value: st.id,
                label: getSupplierTypeLabel(st.id, lang),
              }))}
              triggerClassName="w-full h-[42px] bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-semibold text-[var(--foreground)]"
            />
          </div>
        </section>

        {/* Main 2-Column Workspace Layout */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
          {/* LEFT COLUMN: Identity / Company & Livre de police */}
          <div className="xl:col-span-6 space-y-4">
            {supMode === 'individual' ? (
              <div data-testid="supplier-branch-individual" className="space-y-4">
                {/* Individual Basic Identity */}
                <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border)]">
                    <User className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <h2 className="text-sm font-bold text-[var(--foreground)]">
                      {L(
                        'Identité du particulier',
                        'Данные частного лица (Particulier)',
                        'Անձնական տվյալներ',
                        'ფიზიკური პირის მონაცემები'
                      )}
                    </h2>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                      {L('Civilité *', 'Обращение (Вежливость) *', 'Դիմելաձև *', 'მიმართვა *')}
                    </label>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(['M', 'Mme'] as const).map((civ) => (
                        <button
                          key={civ}
                          type="button"
                          data-testid={`supplier-civility-${civ.toLowerCase()}`}
                          aria-pressed={supCivility === civ}
                          onClick={() => setSupCivility(civ)}
                          className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                            supCivility === civ
                              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                              : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)] hover:border-[var(--primary)]/50'
                          }`}
                        >
                          {getSupplierCivilityLabel(civ, lang)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Nom de famille *', 'Фамилия *', 'Ազգանուն *', 'გვარი *')}
                      </label>
                      <input
                        type="text"
                        data-testid="supplier-lastname-input"
                        {...getNoAutofillProps('supplier-lastname', 'sensitive')}
                        value={supLastName}
                        onChange={(e) => setSupLastName(e.target.value)}
                        placeholder="Dupont"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Prénom *', 'Имя *', 'Անուն *', 'სახელი *')}
                      </label>
                      <input
                        type="text"
                        data-testid="supplier-firstname-input"
                        {...getNoAutofillProps('supplier-firstname', 'sensitive')}
                        value={supFirstName}
                        onChange={(e) => setSupFirstName(e.target.value)}
                        placeholder="Jean"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>
                  </div>
                </section>

                {/* Individual Identity Document (Livre de police) */}
                <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border)]">
                    <IdCard className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <h2 className="text-sm font-bold text-[var(--foreground)]">
                      {L(
                        'Pièce d’identité présentée (Livre de police)',
                        'Предъявлено удостоверение личности (полицейская книжка)',
                        'Ներկայացված անձը հաստատող փաստաթուղթ (Livre de police)',
                        'წარდგენილი პირადობის დამადასტურებელი დოკუმენტი (Livre de police)'
                      )}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Type de document', 'Вид документа', 'Փաստաթղթի տեսակ', 'დოკუმენტის ტიპი')}
                      </label>
                      <ThemedSelect
                        testId="supplier-iddoc-type-select"
                        ariaLabel="Type de document"
                        value={supIdDocType}
                        onChange={(val) => setSupIdDocType(val as SupplierIdentityDocType | '')}
                        options={[
                          {
                            value: '',
                            label: L('— Sélectionner —', '— Выбрать —', '— Ընտրել —', '— არჩევა —'),
                          },
                          ...IDENTITY_DOC_TYPES.filter(
                            (dt) => dt.id !== 'other' || supIdDocType === 'other'
                          ).map((dt) => ({
                            value: dt.id,
                            label: getIdentityDocTypeLabel(dt.id, lang),
                          })),
                        ]}
                        triggerClassName="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-semibold text-[var(--foreground)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Numéro du document', 'Номер документа', 'Փաստաթղթի համար', 'დოკუმენტის ნომერი')}
                      </label>
                      <input
                        type="text"
                        data-testid="supplier-iddoc-number-input"
                        {...getNoAutofillProps('supplier-iddoc-number', 'sensitive')}
                        value={supIdDocNumber}
                        onChange={(e) => setSupIdDocNumber(e.target.value)}
                        placeholder="21AB12345"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-mono tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L(
                          'Date de délivrance (jj.mm.aaaa)',
                          'Дата выдачи (дд.мм.гггг)',
                          'Տրման ամսաթիվ (օր.ամ.տարի)',
                          'გაცემის თარიღი (დღ.თვ.წელი)'
                        )}
                      </label>
                      <FrenchDateInput
                        testId="supplier-iddoc-date-input"
                        fieldKey="supplier-iddoc-date"
                        value={supIdDocIssueDate}
                        onChange={(iso) => setSupIdDocIssueDate(iso)}
                        onRawInputChange={(raw) => setSupIdDocIssueDateRaw(raw)}
                        className="w-full pl-3 pr-9 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Délivré par', 'Кем выдан', 'Ում կողմից է տրվել', 'ვის მიერ არის გაცემული')}
                      </label>
                      <input
                        type="text"
                        data-testid="supplier-iddoc-issuer-input"
                        {...getNoAutofillProps('supplier-iddoc-issuer', 'sensitive')}
                        value={supIdDocIssuer}
                        onChange={(e) => setSupIdDocIssuer(e.target.value)}
                        placeholder="Préfecture..., Mairie..."
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>
                  </div>

                  {/* Profession / Quality + Collapsible R321-3 Explanation */}
                  <div className="pt-1 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[var(--secondary-foreground)]">
                        {L(
                          'Qualité ou profession',
                          'Качество или профессия',
                          'Կարգավիճակ կամ մասնագիտություն',
                          'სტატუსი ან პროფესია'
                        )}
                      </label>
                      <button
                        type="button"
                        data-testid="supplier-r321-info-toggle"
                        aria-expanded={showR321Info}
                        onClick={() => setShowR321Info((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer"
                      >
                        <HelpCircle className="w-3.5 h-3.5" />
                        <span>
                          {L(
                            'Pourquoi ces informations ?',
                            'Почему эта информация?',
                            'Ինչո՞ւ է անհրաժեշտ այս տեղեկությունը',
                            'რატომ არის საჭირო ეს ინფორმაცია?'
                          )}
                        </span>
                      </button>
                    </div>

                    <input
                      type="text"
                      data-testid="supplier-profession-input"
                      {...getNoAutofillProps('supplier-profession', 'sensitive')}
                      value={supProfession}
                      onChange={(e) => setSupProfession(e.target.value)}
                      placeholder="Particulier"
                      className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />

                    {showR321Info && (
                      <div
                        data-testid="supplier-r321-info-box"
                        className="p-3 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/25 text-[11px] leading-relaxed text-[var(--foreground)] space-y-1"
                      >
                        <div className="font-bold flex items-center gap-1.5 text-[var(--primary)]">
                          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {L(
                              'Conformité Code pénal — Art. R321-3 (Livre de police)',
                              'Требование Уголовного кодекса Франции — ст. R321-3 (Livre de police)',
                              'Ֆրանսիայի քրեական օրենսգիրք — հոդված R321-3 (Livre de police)',
                              'საფრანგეთის სისხლის სამართლის კოდექსი — მუხლი R321-3 (Livre de police)'
                            )}
                          </span>
                        </div>
                        <p className="text-[var(--secondary-foreground)]">
                          {L(
                            'La tenue du registre des objets mobiliers (Livre de police) impose l’identification du vendeur particulier (identité, qualité, pièce justificative). Sans ces éléments, la fiche véhicule est considérée comme incomplète lors d’un contrôle.',
                            'Ведение реестра подержанных авто (Livre de police) обязывает фиксировать данные продавца-физлица, его качество/профессию и предъявленный документ личности. Без этих данных запись о приёмке авто в реестре считается неполной при проверке.',
                            'Օգտագործված մեքենաների գրանցամատյանը (Livre de police) պահանջում է արձանագրել վաճառողի տվյալները, կարգավիճակը և փաստաթուղթը։ Առանց դրանց մեքենայի գրառումը համարվում է թերի։',
                            'მეორადი ავტომობილების რეესტრი (Livre de police) ავალდებულებს გამყიდველის მონაცემების, სტატუსისა და პირადობის დოკუმენტის დაფიქსირებას. მათ გარეშე ჩანაწერი არასრულად ითვლება.'
                          )}
                        </p>
                      </div>
                    )}
                  </div>
                </section>
              </div>
            ) : (
              <div data-testid="supplier-branch-professional" className="space-y-4">
                {/* Professional Company Card */}
                <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3.5">
                  <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border)]">
                    <Building2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <h2 className="text-sm font-bold text-[var(--foreground)]">
                      {L(
                        'Informations de l’entreprise',
                        'Реквизиты компании (Professionnel)',
                        'Կազմակերպության տվյալներ',
                        'კომპანიის რეკვიზიტები'
                      )}
                    </h2>
                  </div>

                  {/* Origin Subtype Switcher */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid="supplier-origin-french-btn"
                      aria-pressed={supProfOrigin === 'french'}
                      onClick={() => {
                        setSupProfOrigin('french');
                        if (!supCountry.trim() || supCountry.trim().toLowerCase() !== 'france') {
                          setSupCountry('France');
                        }
                      }}
                      className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        supProfOrigin === 'french'
                          ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]'
                          : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/40'
                      }`}
                    >
                      <Building2 className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {L(
                          'Professionnel français (SIRET)',
                          'Французский профессионал (SIRET)',
                          'Ֆրանսիական ընկերություն (SIRET)',
                          'ფრანგული კომპანია (SIRET)'
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="supplier-origin-foreign-btn"
                      aria-pressed={supProfOrigin === 'foreign'}
                      onClick={() => {
                        setSupProfOrigin('foreign');
                        resetCompanySearchState();
                        if (supCountry.trim().toLowerCase() === 'france') {
                          setSupCountry('');
                        }
                      }}
                      className={`flex items-center justify-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        supProfOrigin === 'foreign'
                          ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--primary)]'
                          : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]/40'
                      }`}
                    >
                      <Globe className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {L(
                          'Professionnel étranger (hors France)',
                          'Иностранный профессионал (вне Франции)',
                          'Արտասահմանյան ընկերություն',
                          'უცხოური კომპანია (საფრანგეთს გარეთ)'
                        )}
                      </span>
                    </button>
                  </div>

                  {supProfOrigin === 'french' ? (
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)]">
                          {L(
                            'Recherche rapide par nom ou SIRET (API Gouv France)',
                            'Поиск компании или SIRET (автозаполнение API Gouv)',
                            'Կազմակերպության կամ SIRET-ի արագ որոնում (API Gouv)',
                            'კომპანიის ან SIRET-ის ძიება (API Gouv)'
                          )}
                        </label>
                        <div className="flex gap-2">
                          <div className="relative flex-1">
                            <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                              type="text"
                              data-testid="supplier-api-gouv-input"
                              {...getNoAutofillProps('supplier-api-gouv-query', 'sensitive')}
                              value={companySearchQuery}
                              onChange={(e) => setCompanySearchQuery(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  void handleSearchFrenchCompany();
                                }
                              }}
                              placeholder={L(
                                'Ex. BCA Enchères ou 552 120 222...',
                                'Напр. BCA Auto Enchères или номер SIRET...',
                                'Օրինակ՝ BCA կամ SIRET...',
                                'მაგ. BCA ან SIRET...'
                              )}
                              className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                            />
                          </div>
                          <button
                            type="button"
                            data-testid="supplier-api-gouv-btn"
                            disabled={isSearchingCompany}
                            onClick={() => void handleSearchFrenchCompany()}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
                          >
                            {isSearchingCompany ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Search className="w-3.5 h-3.5" />
                            )}
                            <span>{L('Rechercher', 'Найти', 'Որոնել', 'ძებნა')}</span>
                          </button>
                        </div>

                        {companySearchError && (
                          <p className="text-[11px] font-medium text-[var(--warning)]">
                            {companySearchError}
                          </p>
                        )}

                        {companySearchResults.length > 0 && (
                          <div
                            data-testid="supplier-api-gouv-results"
                            className="mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--background)] divide-y divide-[var(--border)] shadow-lg"
                          >
                            {companySearchResults.map((res, idx) => (
                              <button
                                key={`${res.siret || res.siren}-${idx}`}
                                type="button"
                                data-testid={`supplier-api-gouv-result-${idx}`}
                                onClick={() => handleSelectFrenchCompanyResult(res)}
                                className="w-full text-left px-3 py-2 hover:bg-[var(--primary)]/10 transition cursor-pointer space-y-0.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-[var(--foreground)] truncate">
                                    {res.name}
                                  </span>
                                  {res.siret && (
                                    <span className="text-[11px] font-mono tabular-nums text-[var(--primary)] shrink-0">
                                      {res.siret}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-[var(--muted-foreground)] truncate">
                                  {[res.address, res.postalCode, res.city].filter(Boolean).join(' ')}
                                </div>
                              </button>
                            ))}
                          </div>
                        )}

                        {hasSearchedCompany &&
                          !isSearchingCompany &&
                          !companySearchError &&
                          companySearchResults.length === 0 && (
                            <p className="text-[11px] text-[var(--muted-foreground)]">
                              {L(
                                'Aucune entreprise trouvée via API Gouv. Saisissez les informations manuellement ci-dessous.',
                                'Ничего не найдено в API Gouv — заполните название и SIRET вручную ниже.',
                                'Ոչինչ չի գտնվել։ Լրացրեք տվյալները ձեռքով ստորև։',
                                'ვერაფერი მოიძებნა — შეავსეთ ველები ხელით.'
                              )}
                            </p>
                          )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                            {L(
                              'Raison sociale / Nom de l’entreprise *',
                              'Название компании *',
                              'Կազմակերպության անվանում *',
                              'კომპანიის დასახელება *'
                            )}
                          </label>
                          <input
                            type="text"
                            data-testid="supplier-name-input"
                            {...getNoAutofillProps('supplier-company-name', 'sensitive')}
                            value={supName}
                            onChange={(e) => setSupName(e.target.value)}
                            placeholder="Ex. BCA Auto Enchères"
                            className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                            {L(
                              'Numéro SIRET (14 chiffres)',
                              'SIRET (можно редактировать)',
                              'SIRET համար',
                              'SIRET ნომერი'
                            )}
                          </label>
                          <input
                            type="text"
                            data-testid="supplier-siret-input"
                            {...getNoAutofillProps('supplier-siret', 'sensitive')}
                            value={supSiret}
                            onChange={(e) => setSupSiret(e.target.value)}
                            placeholder="123 456 789 00012"
                            className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-mono tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                          {L(
                            'Raison sociale / Nom de l’entreprise *',
                            'Название компании *',
                            'Կազմակերպության անվանում *',
                            'კომპანიის დასახელება *'
                          )}
                        </label>
                        <input
                          type="text"
                          data-testid="supplier-name-input"
                          {...getNoAutofillProps('supplier-foreign-name', 'sensitive')}
                          value={supName}
                          onChange={(e) => setSupName(e.target.value)}
                          placeholder="Ex. Autohaus Müller GmbH"
                          className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                          {L(
                            'N° TVA intracommunautaire / Immatriculation (optionnel)',
                            'Номер НДС (TVA intra-EU) / рег. номер (опционально)',
                            'ԵՄ ԱԱՀ / Գրանցման համար (ոչ պարտադիր)',
                            'დღგ-ს / რეგისტრაციის ნომერი (არასავალდებულო)'
                          )}
                        </label>
                        <input
                          type="text"
                          data-testid="supplier-vat-input"
                          {...getNoAutofillProps('supplier-vat-number', 'sensitive')}
                          value={supVatNumber}
                          onChange={(e) => setSupVatNumber(e.target.value)}
                          placeholder="DE123456789 / BE0123456789"
                          className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-mono tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </div>
                    </div>
                  )}
                </section>

                {/* Company Representative (Livre de police) */}
                <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden">
                  <button
                    type="button"
                    data-testid="toggle-company-rep-section"
                    aria-expanded={showRepSection}
                    onClick={() => setShowRepSection((prev) => !prev)}
                    className="w-full flex items-center justify-between gap-2 text-left p-4 sm:px-5 text-sm font-bold text-[var(--foreground)] hover:bg-[var(--ag-table-row-hover)] transition cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-2">
                      <IdCard className="w-4 h-4 text-[var(--primary)] shrink-0" />
                      <span>
                        {L(
                          'Représentant de l’entreprise (pour le Livre de police)',
                          'Представитель компании (для полицейской книжки)',
                          'Ընկերության ներկայացուցիչ (Livre de police-ի համար)',
                          'კომპანიის წარმომადგენელი (Livre de police-სთვის)'
                        )}
                      </span>
                    </span>
                    {showRepSection ? (
                      <ChevronUp className="w-4 h-4 text-[var(--muted-foreground)] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[var(--muted-foreground)] shrink-0" />
                    )}
                  </button>

                  {showRepSection && (
                    <div
                      data-testid="supplier-company-rep-fields"
                      className="p-4 sm:p-5 pt-0 border-t border-[var(--border)] grid grid-cols-1 sm:grid-cols-2 gap-3"
                    >
                      <div className="pt-3 sm:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                            {L(
                              'Nom du représentant',
                              'Фамилия представителя',
                              'Ներկայացուցչի ազգանունը',
                              'წარმომადგენლის გვარი'
                            )}
                          </label>
                          <input
                            type="text"
                            data-testid="supplier-rep-lastname-input"
                            {...getNoAutofillProps('supplier-rep-lastname', 'sensitive')}
                            value={supRepLastName}
                            onChange={(e) => setSupRepLastName(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                            {L(
                              'Prénom du représentant',
                              'Имя представителя',
                              'Ներկայացուցչի անունը',
                              'წარმომადგენლის სახელი'
                            )}
                          </label>
                          <input
                            type="text"
                            data-testid="supplier-rep-firstname-input"
                            {...getNoAutofillProps('supplier-rep-firstname', 'sensitive')}
                            value={supRepFirstName}
                            onChange={(e) => setSupRepFirstName(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                          {L(
                            'Qualité / Fonction',
                            'Должность / качество',
                            'Պաշտոն / կարգավիճակ',
                            'თანამდებობა / სტატუსი'
                          )}
                        </label>
                        <input
                          type="text"
                          data-testid="supplier-rep-role-input"
                          {...getNoAutofillProps('supplier-rep-role', 'sensitive')}
                          value={supProfession}
                          onChange={(e) => setSupProfession(e.target.value)}
                          placeholder="Gérant, Président, Salarié habilité..."
                          className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                          {L(
                            'Adresse du représentant',
                            'Адрес представителя',
                            'Ներկայացուցչի հասցեն',
                            'წარმომადგენლის მისამართი'
                          )}
                        </label>
                        <input
                          type="text"
                          data-testid="supplier-rep-address-input"
                          {...getNoAutofillProps('supplier-rep-address', 'sensitive')}
                          value={supRepAddress}
                          onChange={(e) => setSupRepAddress(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                          {L(
                            'Pièce d’identité (optionnel)',
                            'Вид документа (опционально)',
                            'Փաստաթղթի տեսակ (ոչ պարտադիր)',
                            'დოკუმენტის ტიპი (არასავალდებულო)'
                          )}
                        </label>
                        <ThemedSelect
                          testId="supplier-rep-iddoc-type-select"
                          ariaLabel="Type de document du représentant"
                          value={supIdDocType}
                          onChange={(val) => setSupIdDocType(val as SupplierIdentityDocType | '')}
                          options={[
                            {
                              value: '',
                              label: L('— Sélectionner —', '— Выбрать —', '— Ընտրել —', '— არჩევა —'),
                            },
                            ...IDENTITY_DOC_TYPES.filter(
                              (dt) => dt.id !== 'other' || supIdDocType === 'other'
                            ).map((dt) => ({
                              value: dt.id,
                              label: getIdentityDocTypeLabel(dt.id, lang),
                            })),
                          ]}
                          triggerClassName="w-full bg-[var(--background)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-semibold text-[var(--foreground)]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                          {L('Numéro du document', 'Номер документа', 'Փաստաթղթի համար', 'დოკუმენტის ნომერი')}
                        </label>
                        <input
                          type="text"
                          data-testid="supplier-rep-iddoc-number-input"
                          {...getNoAutofillProps('supplier-rep-iddoc-number', 'sensitive')}
                          value={supIdDocNumber}
                          onChange={(e) => setSupIdDocNumber(e.target.value)}
                          className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-mono tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                          {L(
                            'Date de délivrance (jj.mm.aaaa)',
                            'Дата выдачи (дд.мм.гггг)',
                            'Տրման ամսաթիվ',
                            'გაცემის თარიღი'
                          )}
                        </label>
                        <FrenchDateInput
                          testId="supplier-rep-iddoc-date-input"
                          fieldKey="supplier-rep-iddoc-date"
                          value={supIdDocIssueDate}
                          onChange={(iso) => setSupIdDocIssueDate(iso)}
                          onRawInputChange={(raw) => setSupIdDocIssueDateRaw(raw)}
                          className="w-full pl-3 pr-9 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                          {L('Délivré par', 'Кем выдан', 'Ում կողմից է տրվել', 'ვის მიერ არის გაცემული')}
                        </label>
                        <input
                          type="text"
                          data-testid="supplier-rep-iddoc-issuer-input"
                          {...getNoAutofillProps('supplier-rep-iddoc-issuer', 'sensitive')}
                          value={supIdDocIssuer}
                          onChange={(e) => setSupIdDocIssuer(e.target.value)}
                          placeholder="Préfecture..., Mairie..."
                          className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </div>
                    </div>
                  )}
                </section>
              </div>
            )}
          </div>

          {/* RIGHT COLUMN: Address, Contacts, Notes & Consignor (Déposant) */}
          <div className="xl:col-span-6 space-y-4">
            <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center gap-2 pb-2.5 border-b border-[var(--border)]">
                <MapPin className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <h2 className="text-sm font-bold text-[var(--foreground)]">
                  {L(
                    'Adresse & Coordonnées',
                    'Адрес и контактные данные',
                    'Հասցե և կոնտակտներ',
                    'მისამართი და კონტაქტები'
                  )}
                </h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L('Adresse *', 'Адрес *', 'Հասցե *', 'მისამართი *')}
                  </label>
                  <input
                    type="text"
                    data-testid="supplier-address-input"
                    {...getNoAutofillProps('supplier-address', 'sensitive')}
                    value={supAddress}
                    onChange={(e) => setSupAddress(e.target.value)}
                    placeholder="12 Rue de la République"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L('Code postal *', 'Почтовый индекс *', 'Փոստային ինդեքս *', 'საფოსტო ინდექსი *')}
                  </label>
                  <input
                    type="text"
                    data-testid="supplier-postal-code-input"
                    {...getNoAutofillProps('supplier-postal-code', 'sensitive')}
                    value={supPostalCode}
                    onChange={(e) => setSupPostalCode(e.target.value)}
                    placeholder="75001"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L('Ville *', 'Город *', 'Քաղաք *', 'ქალაქი *')}
                  </label>
                  <input
                    type="text"
                    data-testid="supplier-city-input"
                    {...getNoAutofillProps('supplier-city', 'sensitive')}
                    value={supCity}
                    onChange={(e) => setSupCity(e.target.value)}
                    placeholder="Paris"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L('Pays', 'Страна', 'Երկիր', 'ქვეყანა')}
                  </label>
                  <input
                    type="text"
                    data-testid="supplier-country-input"
                    {...getNoAutofillProps('supplier-country', 'sensitive')}
                    value={supCountry}
                    onChange={(e) => setSupCountry(e.target.value)}
                    placeholder={
                      supMode === 'professional' && supProfOrigin === 'foreign'
                        ? 'Allemagne, Belgique...'
                        : 'France'
                    }
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {t('phone')}
                  </label>
                  <input
                    type="text"
                    data-testid="supplier-phone-input"
                    {...getNoAutofillProps('supplier-phone', 'sensitive')}
                    value={supPhone}
                    onChange={(e) => setSupPhone(e.target.value)}
                    placeholder="+33 6 12 34 56 78"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {t('email')}
                  </label>
                  <input
                    type="email"
                    data-testid="supplier-email-input"
                    {...getNoAutofillProps('supplier-email', 'sensitive')}
                    value={supEmail}
                    onChange={(e) => setSupEmail(e.target.value)}
                    placeholder="contact@exemple.fr"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L(
                      'Notes / Contact alternatif (optionnel)',
                      'Примечание / альтернативный контакт (опционально)',
                      'Նշումներ / այլընտրանքային կոնտակտ',
                      'შენიშვნა / ალტერნატიული კონტაქტი'
                    )}
                  </label>
                  <textarea
                    rows={3}
                    data-testid="supplier-notes-input"
                    {...getNoAutofillProps('supplier-notes', 'sensitive')}
                    value={supNotes}
                    onChange={(e) => setSupNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>
              </div>
            </section>

            {/* Consignor / Dépôt-vente Card */}
            <label
              data-testid="supplier-consignor-label"
              className="flex items-start gap-3 p-4 sm:p-5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition cursor-pointer"
            >
              <input
                type="checkbox"
                data-testid="supplier-consignor-checkbox"
                checked={supIsConsignor}
                onChange={(e) => setSupIsConsignor(e.target.checked)}
                className="mt-0.5 w-4 h-4 rounded accent-[var(--primary)] cursor-pointer shrink-0"
              />
              <div className="space-y-0.5">
                <div className="text-xs sm:text-sm font-bold text-[var(--foreground)]">
                  {L(
                    'Déposant — dépôt-vente (mise en dépôt)',
                    'Комитент / сдача на реализацию (Déposant — dépôt-vente)',
                    'Կոմիտենտ / վաճառքի հանձնում (Déposant — dépôt-vente)',
                    'კომიტენტი / რეალიზაციაზე ჩაბარება (Déposant — dépôt-vente)'
                  )}
                </div>
                <div className="text-xs text-[var(--muted-foreground)]">
                  {L(
                    'Cochez si ce fournisseur confie ses véhicules en dépôt-vente / garde.',
                    'Отметьте, если этот поставщик сдаёт автомобили на реализацию / хранение.',
                    'Նշեք, եթե այս մատակարարը հանձնում է մեքենաներ իրացման կամ պահպանման համար։',
                    'მონიშნეთ, თუ ეს მომწოდებელი აბარებს ავტომობილებს რეალიზაციაზე / შესანახად.'
                  )}
                </div>
              </div>
            </label>
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div
          data-testid="supplier-form-action-bar"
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
              data-testid="supplier-form-cancel-btn"
              onClick={onCancel}
              className="px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 transition cursor-pointer"
            >
              {t('cancelBtn')}
            </button>
            <button
              type="submit"
              data-testid="save-supplier-btn"
              disabled={isSavingSupplier}
              className="px-5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-60"
            >
              {isSavingSupplier
                ? L('Enregistrement...', 'Сохранение...', 'Պահպանում...', 'შენახვა...')
                : editingSupplier
                ? L(
                    'Enregistrer les modifications',
                    'Сохранить изменения',
                    'Պահպանել փոփոխությունները',
                    'ცვლილებების შენახვა'
                  )
                : L(
                    'Créer le fournisseur',
                    'Создать поставщика',
                    'Ստեղծել մատակարար',
                    'მომწოდებლის შექმნა'
                  )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
