import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Edit3,
  IdCard,
  Loader2,
  MapPin,
  Search,
  User,
} from 'lucide-react';
import {
  Client,
  ClientType,
  SupplierCivility,
  SupplierIdentityDocType,
} from '../types/garage';
import { addClient, updateClient } from '../services/garageService';
import {
  findDuplicateClientBySiret,
  formatClientDisplayName,
  formatDuplicateClientSiretWarning,
  validateClientInput,
} from '../utils/clients';
import { IDENTITY_DOC_TYPES, getIdentityDocTypeLabel, getSupplierCivilityLabel } from '../utils/suppliers';
import {
  FrenchCompanySearchResult,
  isoToFrenchDate,
  resolveCompanyVatNumber,
  searchFrenchCompanies,
} from '../utils/frenchCompanyLookup';
import {
  CERFA_STREET_TYPES,
  matchCanonicalStreetType,
  normalizeSplitAddressParts,
} from '../utils/cerfa15776';
import { FORM_NO_AUTOFILL_PROPS, getNoAutofillProps } from '../utils/formAutofillUtils';
import { DEFAULT_GARAGE_ID } from '../utils/garageUtils';
import { pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { ThemedSelect } from './ThemedSelect';
import { FrenchDateInput } from './FrenchDateInput';

interface ClientFormPageProps {
  editingClient: Client | null;
  userId: string;
  activeGarageId: string | null;
  existingClients?: readonly Client[];
  returnTargetLabel?: string;
  onCancel: () => void;
  onOpenExistingClient?: (client: Client) => void;
  onGoToExistingClientInList?: (client: Client) => void;
  onValidationToast?: (message: string) => void;
  onSaved: (client: Client, isEdit: boolean) => void;
}

export const ClientFormPage: React.FC<ClientFormPageProps> = ({
  editingClient,
  userId,
  activeGarageId,
  existingClients = [],
  returnTargetLabel,
  onCancel,
  onOpenExistingClient,
  onGoToExistingClientInList,
  onValidationToast,
  onSaved,
}) => {
  const { lang, t } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const rootRef = useRef<HTMLDivElement | null>(null);
  const siretDuplicateRef = useRef<HTMLDivElement | null>(null);

  const [clientType, setClientType] = useState<ClientType>(
    editingClient?.type || 'individual'
  );

  // Individual fields
  const [civility, setCivility] = useState<SupplierCivility>(
    editingClient?.civility || ''
  );
  const [lastName, setLastName] = useState(editingClient?.lastName || '');
  const [firstName, setFirstName] = useState(editingClient?.firstName || '');
  const [birthDate, setBirthDate] = useState(editingClient?.birthDate || '');
  const [birthDateRaw, setBirthDateRaw] = useState(
    editingClient?.birthDate ? isoToFrenchDate(editingClient.birthDate) : ''
  );
  const [birthPlace, setBirthPlace] = useState(editingClient?.birthPlace || '');
  const [idDocType, setIdDocType] = useState<SupplierIdentityDocType | string>(
    editingClient?.identityDocType || ''
  );
  const [idDocNumber, setIdDocNumber] = useState(editingClient?.identityDocNumber || '');
  const [idDocIssueDate, setIdDocIssueDate] = useState(
    editingClient?.identityDocIssueDate || ''
  );
  const [idDocIssueDateRaw, setIdDocIssueDateRaw] = useState(
    editingClient?.identityDocIssueDate
      ? isoToFrenchDate(editingClient.identityDocIssueDate)
      : ''
  );
  const [idDocIssuer, setIdDocIssuer] = useState(editingClient?.identityDocIssuer || '');

  // Company fields
  const [companyName, setCompanyName] = useState(
    editingClient?.type === 'company'
      ? editingClient.companyName || editingClient.name || ''
      : ''
  );
  const [siret, setSiret] = useState(editingClient?.siret || '');
  const [vatNumber, setVatNumber] = useState(editingClient?.vatNumber || '');
  const [repLastName, setRepLastName] = useState(editingClient?.repLastName || '');
  const [repFirstName, setRepFirstName] = useState(editingClient?.repFirstName || '');
  const [repRole, setRepRole] = useState(
    editingClient?.repRole || editingClient?.contactPerson || ''
  );

  // French company API lookup
  const [companySearchQuery, setCompanySearchQuery] = useState('');
  const [companySearchResults, setCompanySearchResults] = useState<FrenchCompanySearchResult[]>([]);
  const [isSearchingCompany, setIsSearchingCompany] = useState(false);
  const [companySearchError, setCompanySearchError] = useState<string | null>(null);
  const [hasSearchedCompany, setHasSearchedCompany] = useState(false);

  // Common address & contacts
  const initialSplitAddress = normalizeSplitAddressParts({
    streetNumber: editingClient?.streetNumber,
    streetExtension: editingClient?.streetExtension,
    streetType: editingClient?.streetType,
    streetName: editingClient?.streetName,
    rawAddress: editingClient?.address,
  });
  const [streetNumber, setStreetNumber] = useState(initialSplitAddress.streetNumber);
  const [streetExtension, setStreetExtension] = useState(initialSplitAddress.streetExtension);
  const [streetType, setStreetType] = useState(
    matchCanonicalStreetType(initialSplitAddress.streetType)
  );
  const [streetName, setStreetName] = useState(initialSplitAddress.streetName);
  const [postalCode, setPostalCode] = useState(editingClient?.postalCode || '');
  const [city, setCity] = useState(editingClient?.city || '');
  const [country, setCountry] = useState(editingClient?.country || 'France');
  const [phone, setPhone] = useState(editingClient?.phone || '');
  const [email, setEmail] = useState(editingClient?.email || '');
  const [notes, setNotes] = useState(editingClient?.notes || '');

  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const duplicateSiretClient = useMemo(
    () =>
      clientType === 'company'
        ? findDuplicateClientBySiret(siret, existingClients, editingClient?.id)
        : null,
    [clientType, siret, existingClients, editingClient?.id]
  );

  const duplicateSiretWarning = useMemo(
    () =>
      duplicateSiretClient
        ? formatDuplicateClientSiretWarning(duplicateSiretClient, lang)
        : null,
    [duplicateSiretClient, lang]
  );

  useEffect(() => {
    setClientType(editingClient?.type || 'individual');
    setCivility(editingClient?.civility || '');
    setLastName(editingClient?.lastName || '');
    setFirstName(editingClient?.firstName || '');
    setBirthDate(editingClient?.birthDate || '');
    setBirthDateRaw(
      editingClient?.birthDate ? isoToFrenchDate(editingClient.birthDate) : ''
    );
    setBirthPlace(editingClient?.birthPlace || '');
    setIdDocType(editingClient?.identityDocType || '');
    setIdDocNumber(editingClient?.identityDocNumber || '');
    setIdDocIssueDate(editingClient?.identityDocIssueDate || '');
    setIdDocIssueDateRaw(
      editingClient?.identityDocIssueDate
        ? isoToFrenchDate(editingClient.identityDocIssueDate)
        : ''
    );
    setIdDocIssuer(editingClient?.identityDocIssuer || '');
    setCompanyName(
      editingClient?.type === 'company'
        ? editingClient.companyName || editingClient.name || ''
        : ''
    );
    setSiret(editingClient?.siret || '');
    setVatNumber(editingClient?.vatNumber || '');
    setRepLastName(editingClient?.repLastName || '');
    setRepFirstName(editingClient?.repFirstName || '');
    setRepRole(editingClient?.repRole || editingClient?.contactPerson || '');
    const nextSplit = normalizeSplitAddressParts({
      streetNumber: editingClient?.streetNumber,
      streetExtension: editingClient?.streetExtension,
      streetType: editingClient?.streetType,
      streetName: editingClient?.streetName,
      rawAddress: editingClient?.address,
    });
    setStreetNumber(nextSplit.streetNumber);
    setStreetExtension(nextSplit.streetExtension);
    setStreetType(matchCanonicalStreetType(nextSplit.streetType));
    setStreetName(nextSplit.streetName);
    setPostalCode(editingClient?.postalCode || '');
    setCity(editingClient?.city || '');
    setCountry(editingClient?.country || 'France');
    setPhone(editingClient?.phone || '');
    setEmail(editingClient?.email || '');
    setNotes(editingClient?.notes || '');
    setError(null);
    setCompanySearchQuery('');
    setCompanySearchResults([]);
    setCompanySearchError(null);
    setHasSearchedCompany(false);
  }, [editingClient]);

  const handleSearchFrenchCompany = async () => {
    const q = companySearchQuery.trim();
    if (q.length < 2) {
      setCompanySearchError(
        L(
          'Saisissez au moins 2 caractères ou un SIRET.',
          'Введите минимум 2 символа или номер SIRET.',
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
      const results = await searchFrenchCompanies(q);
      setCompanySearchResults(results);
    } catch {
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
    setCompanyName(item.name);
    if (item.siret) setSiret(item.siret);
    const resolvedVat = resolveCompanyVatNumber(item);
    if (resolvedVat) setVatNumber(resolvedVat);
    if (item.address) {
      const apiSplit = normalizeSplitAddressParts({ rawAddress: item.address });
      setStreetNumber(apiSplit.streetNumber);
      setStreetExtension(apiSplit.streetExtension);
      setStreetType(matchCanonicalStreetType(apiSplit.streetType));
      setStreetName(apiSplit.streetName);
    }
    if (item.postalCode) setPostalCode(item.postalCode);
    if (item.city) setCity(item.city);
    setCountry('France');
    if (item.repLastName && !repLastName.trim()) setRepLastName(item.repLastName);
    if (item.repFirstName && !repFirstName.trim()) setRepFirstName(item.repFirstName);
    if (item.repRole && !repRole.trim()) setRepRole(item.repRole);
    setCompanySearchQuery(item.name);
    setCompanySearchResults([]);
    setHasSearchedCompany(false);
    setCompanySearchError(null);
  };

  const formatValidationError = (codes: string[]): string => {
    const map: Record<string, string> = {
      lastname_required: L(
        'Veuillez saisir le nom de famille.',
        'Укажите фамилию клиента.',
        'Նշեք հաճախորդի ազգանունը։',
        'მიუთითეთ კლიენტის გვარი.'
      ),
      firstname_required: L(
        'Veuillez saisir le prénom.',
        'Укажите имя клиента.',
        'Նշեք հաճախորդի անունը։',
        'მიუთითეთ კლიენტის სახელი.'
      ),
      company_name_required: L(
        'Veuillez saisir la raison sociale de l’entreprise.',
        'Укажите название компании.',
        'Նշեք կազմակերպության անվանումը։',
        'მიუთითეთ კომპანიის დასახელება.'
      ),
      name_required: L(
        'Veuillez saisir le nom du client.',
        'Укажите имя клиента или название компании.',
        'Նշեք հաճախորդի անունը։',
        'მიუთითეთ კლიენტის სახელი.'
      ),
      name_too_long: L(
        'Nom trop long (max 140 caractères).',
        'Имя слишком длинное (макс. 140 символов).',
        'Անունը չափազանց երկար է (առավելագույնը 140 նիշ)։',
        'სახელი ძალიან გრძელია (მაქს. 140 სიმბოლო).'
      ),
      invalid_email: L(
        'Format d’email invalide.',
        'Неверный формат email.',
        'Էլ. փոստի սխալ ձևաչափ։',
        'ელფოსტის არასწორი ფორმატი.'
      ),
      invalid_birth_date: L(
        'Date de naissance invalide (format jj.mm.aaaa).',
        'Неверная дата рождения (формат дд.мм.гггг).',
        'Ծննդյան սխալ ամսաթիվ (օր.ամ.տարի)։',
        'დაბადების არასწორი თარიღი (დღ.თვ.წელი).'
      ),
      invalid_issue_date: L(
        'Date de délivrance invalide (format jj.mm.aaaa).',
        'Неверная дата выдачи документа (формат дд.мм.гггг).',
        'Փաստաթղթի տրման սխալ ամսաթիվ (օր.ամ.տարի)։',
        'დოკუმენტის გაცემის არასწორი თარიღი (დღ.თვ.წელი).'
      ),
    };
    return codes.map((c) => map[c] || c).join(' ');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const computedName =
      clientType === 'company'
        ? companyName.trim()
        : formatClientDisplayName({
            type: 'individual',
            name: `${lastName.trim()} ${firstName.trim()}`.trim(),
            lastName: lastName.trim(),
            firstName: firstName.trim(),
          });

    const errs = validateClientInput({
      type: clientType,
      name: computedName,
      firstName,
      lastName,
      companyName,
      email,
      birthDateRaw,
      identityDocIssueDateRaw: idDocIssueDateRaw,
    });
    if (errs.length > 0) {
      setError(formatValidationError(errs));
      rootRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }

    if (clientType === 'company' && duplicateSiretClient && duplicateSiretWarning) {
      setError(duplicateSiretWarning.message);
      onValidationToast?.(duplicateSiretWarning.message);
      siretDuplicateRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    const splitParts = normalizeSplitAddressParts({
      streetNumber: streetNumber.trim(),
      streetExtension: streetExtension.trim(),
      streetType: streetType.trim(),
      streetName: streetName.trim(),
    });
    const canonicalStreetType = matchCanonicalStreetType(splitParts.streetType);
    const composedAddress = [
      splitParts.streetNumber,
      splitParts.streetExtension,
      canonicalStreetType,
      splitParts.streetName,
    ]
      .filter(Boolean)
      .join(' ');
    const resolvedRepContact = [repFirstName.trim(), repLastName.trim()]
      .filter(Boolean)
      .join(' ');
    const resolvedCountry = country.trim() || 'France';

    try {
      setIsSaving(true);
      setError(null);

      if (editingClient) {
        const updates: Partial<Client> = {
          type: clientType,
          name: computedName,
          civility: clientType === 'individual' ? civility : '',
          lastName: clientType === 'individual' ? lastName.trim() : '',
          firstName: clientType === 'individual' ? firstName.trim() : '',
          birthDate: clientType === 'individual' ? birthDate.trim() : '',
          birthPlace: clientType === 'individual' ? birthPlace.trim() : '',
          identityDocType: clientType === 'individual' ? idDocType : '',
          identityDocNumber: clientType === 'individual' ? idDocNumber.trim() : '',
          identityDocIssueDate: clientType === 'individual' ? idDocIssueDate.trim() : '',
          identityDocIssuer: clientType === 'individual' ? idDocIssuer.trim() : '',
          companyName: clientType === 'company' ? companyName.trim() : '',
          siret: clientType === 'company' ? siret.trim() : '',
          vatNumber: clientType === 'company' ? vatNumber.trim() : '',
          repLastName: clientType === 'company' ? repLastName.trim() : '',
          repFirstName: clientType === 'company' ? repFirstName.trim() : '',
          repRole: clientType === 'company' ? repRole.trim() : '',
          contactPerson: clientType === 'company' ? resolvedRepContact : '',
          phone: phone.trim(),
          email: email.trim(),
          address: composedAddress,
          postalCode: postalCode.trim(),
          city: city.trim(),
          country: resolvedCountry,
          streetNumber: splitParts.streetNumber,
          streetExtension: splitParts.streetExtension,
          streetType: canonicalStreetType,
          streetName: splitParts.streetName,
          notes: notes.trim(),
        };
        await updateClient(editingClient.id, updates);
        const saved: Client = {
          ...editingClient,
          ...updates,
          updatedAt: new Date().toISOString(),
        };
        onSaved(saved, true);
      } else {
        const created = await addClient({
          userId,
          garageId: activeGarageId || DEFAULT_GARAGE_ID,
          type: clientType,
          name: computedName,
          civility: clientType === 'individual' ? civility : undefined,
          lastName: clientType === 'individual' ? lastName.trim() : undefined,
          firstName: clientType === 'individual' ? firstName.trim() : undefined,
          birthDate: clientType === 'individual' ? birthDate.trim() || undefined : undefined,
          birthPlace: clientType === 'individual' ? birthPlace.trim() || undefined : undefined,
          identityDocType: clientType === 'individual' ? idDocType || undefined : undefined,
          identityDocNumber:
            clientType === 'individual' ? idDocNumber.trim() || undefined : undefined,
          identityDocIssueDate:
            clientType === 'individual' ? idDocIssueDate.trim() || undefined : undefined,
          identityDocIssuer:
            clientType === 'individual' ? idDocIssuer.trim() || undefined : undefined,
          companyName: clientType === 'company' ? companyName.trim() : undefined,
          siret: clientType === 'company' ? siret.trim() || undefined : undefined,
          vatNumber: clientType === 'company' ? vatNumber.trim() || undefined : undefined,
          repLastName: clientType === 'company' ? repLastName.trim() || undefined : undefined,
          repFirstName: clientType === 'company' ? repFirstName.trim() || undefined : undefined,
          repRole: clientType === 'company' ? repRole.trim() || undefined : undefined,
          contactPerson:
            clientType === 'company' ? resolvedRepContact || undefined : undefined,
          phone: phone.trim() || undefined,
          email: email.trim() || undefined,
          address: composedAddress || undefined,
          postalCode: postalCode.trim() || undefined,
          city: city.trim() || undefined,
          country: resolvedCountry,
          streetNumber: splitParts.streetNumber || undefined,
          streetExtension: splitParts.streetExtension || undefined,
          streetType: canonicalStreetType || undefined,
          streetName: splitParts.streetName || undefined,
          notes: notes.trim() || undefined,
        });
        onSaved(created, false);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : L(
              'Erreur lors de l’enregistrement.',
              'Ошибка при сохранении клиента.',
              'Հաճախորդին պահպանելիս սխալ տեղի ունեցավ։',
              'კლიენტის შენახვის შეცდომა.'
            )
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      ref={rootRef}
      data-testid="client-form-page"
      className="min-w-0 overflow-x-clip space-y-3 md:space-y-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:pb-0"
    >
      {/* Top Header Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-3">
        <div className="flex flex-col items-start gap-2 md:flex-row md:items-start md:gap-3">
          <button
            type="button"
            data-testid="client-form-back-btn"
            onClick={onCancel}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 md:px-3 md:py-2 rounded-[var(--ag-button-radius)] bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span>
              {returnTargetLabel
                ? returnTargetLabel
                : L('Retour aux clients', 'Назад к клиентам', 'Հետ դեպի հաճախորդներ', 'კლიენტებთან დაბრუნება')}
            </span>
          </button>

          <div className="min-w-0 w-full md:w-auto">
            <h1 className="text-[17px] leading-snug md:text-xl md:leading-normal font-extrabold text-[var(--foreground)] tracking-tight">
              {editingClient
                ? L(
                    'Modifier la fiche client',
                    'Редактировать клиента',
                    'Խմբագրել հաճախորդի քարտը',
                    'კლიენტის რედაქტირება'
                  )
                : L(
                    'Nouveau client (Acquéreur)',
                    'Новый клиент (Покупатель)',
                    'Նոր հաճախորդ (Գնորդ)',
                    'ახალი კლიენტი (მყიდველი)'
                  )}
            </h1>
            <p className="text-xs leading-snug md:leading-normal text-[var(--muted-foreground)] mt-0.5">
              {L(
                'Coordonnées utilisées pour les ventes, le Cerfa 15776*02 et le Livre de police',
                'Данные покупателя используются при продаже авто, в Cerfa 15776*02 и Livre de police',
                'Տվյալները օգտագործվում են վաճառքի, Cerfa 15776*02 և Livre de police-ի համար',
                'მონაცემები გამოიყენება გაყიდვისას, Cerfa 15776*02-სა და Livre de police-ში'
              )}
            </p>
          </div>
        </div>
      </div>

      <form {...FORM_NO_AUTOFILL_PROPS} onSubmit={handleSubmit} className="space-y-3 md:space-y-4">
        {error && (
          <div
            data-testid="client-form-error"
            className="p-3.5 rounded-xl bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-xs font-medium text-[var(--ag-expense-color)] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* Client Type Switcher */}
        <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 md:p-5 space-y-2 md:space-y-3">
          <label className="block text-xs font-bold text-[var(--secondary-foreground)]">
            {L('Statut de l’acquéreur', 'Тип клиента', 'Հաճախորդի տիպ', 'კლიენტის ტიპი')}
          </label>
          <div className="grid grid-cols-2 gap-2 md:gap-2.5 items-stretch">
            <button
              type="button"
              data-testid="client-mode-individual-btn"
              aria-pressed={clientType === 'individual'}
              onClick={() => {
                setClientType('individual');
                setError(null);
              }}
              className={`h-full md:h-auto min-h-[44px] md:min-h-0 flex items-center justify-center text-center gap-1.5 md:gap-2 px-2 py-2 md:px-3 md:py-2.5 rounded-xl border text-[11px] leading-tight md:text-xs md:leading-normal font-bold transition cursor-pointer ${
                clientType === 'individual'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-sm'
                  : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)] hover:border-[var(--primary)]/50'
              }`}
            >
              <User className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
              <span>
                {L(
                  'Particulier (Personne physique)',
                  'Частное лицо (Particulier)',
                  'Անհատ (Particulier)',
                  'ფიზიკური პირი (Particulier)'
                )}
              </span>
            </button>

            <button
              type="button"
              data-testid="client-mode-company-btn"
              aria-pressed={clientType === 'company'}
              onClick={() => {
                setClientType('company');
                setError(null);
              }}
              className={`h-full md:h-auto min-h-[44px] md:min-h-0 flex items-center justify-center text-center gap-1.5 md:gap-2 px-2 py-2 md:px-3 md:py-2.5 rounded-xl border text-[11px] leading-tight md:text-xs md:leading-normal font-bold transition cursor-pointer ${
                clientType === 'company'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-sm'
                  : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)] hover:border-[var(--primary)]/50'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 md:w-4 md:h-4 shrink-0" />
              <span>
                {L(
                  'Entreprise (Professionnel)',
                  'Компания (Professionnel)',
                  'Կազմակերպություն (Professionnel)',
                  'კომპანია (Professionnel)'
                )}
              </span>
            </button>
          </div>
        </section>

        {/* Main 2-Column Workspace */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 md:gap-4 items-start">
          {/* LEFT COLUMN: Individual or Company Identity */}
          <div className="xl:col-span-6 space-y-3 md:space-y-4">
            {clientType === 'individual' ? (
              <>
                <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 md:p-5 space-y-3 md:space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 md:pb-2.5 border-b border-[var(--border)]">
                    <User className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <h2 className="text-sm font-bold text-[var(--foreground)]">
                      {L(
                        'Identité du particulier',
                        'Личные данные (Particulier)',
                        'Անձնական տվյալներ',
                        'ფიზიკური პირის მონაცემები'
                      )}
                    </h2>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1.5">
                      {L('Civilité', 'Обращение', 'Դիմելաձև', 'მიმართვა')}
                    </label>
                    <div className="grid grid-cols-2 gap-2 md:gap-2.5 items-stretch">
                      {(['M', 'Mme'] as const).map((civ) => (
                        <button
                          key={civ}
                          type="button"
                          data-testid={`client-civility-${civ.toLowerCase()}`}
                          aria-pressed={civility === civ}
                          onClick={() => setCivility((prev) => (prev === civ ? '' : civ))}
                          className={`h-full md:h-auto min-h-[38px] md:min-h-0 flex items-center justify-center text-center px-2.5 py-2 md:px-3 md:py-2 rounded-xl border text-xs leading-tight md:leading-normal font-bold transition cursor-pointer ${
                            civility === civ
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
                        data-testid="client-lastname-input"
                        {...getNoAutofillProps('client-lastname', 'sensitive')}
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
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
                        data-testid="client-firstname-input"
                        {...getNoAutofillProps('client-firstname', 'sensitive')}
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        placeholder="Jean"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>
                  </div>

                  {/* Birth date & place for Cerfa 15776*01 */}
                  <div className="pt-1 border-t border-[var(--border)]/60 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="flex items-center gap-1.5 text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        <Calendar className="w-3.5 h-3.5 text-[var(--primary)]" />
                        <span>
                          {L(
                            'Date de naissance (Cerfa)',
                            'Дата рождения (для Cerfa)',
                            'Ծննդյան ամսաթիվ (Cerfa)',
                            'დაბადების თარიღი (Cerfa)'
                          )}
                        </span>
                      </label>
                      <FrenchDateInput
                        testId="client-birthdate-input"
                        fieldKey="client-birthdate"
                        value={birthDate}
                        onChange={(iso) => setBirthDate(iso)}
                        onRawInputChange={(raw) => setBirthDateRaw(raw)}
                        className="w-full pl-3 pr-9 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L(
                          'Lieu de naissance (À)',
                          'Место рождения',
                          'Ծննդավայր',
                          'დაბადების ადგილი'
                        )}
                      </label>
                      <input
                        type="text"
                        data-testid="client-birthplace-input"
                        {...getNoAutofillProps('client-birthplace', 'sensitive')}
                        value={birthPlace}
                        onChange={(e) => setBirthPlace(e.target.value)}
                        placeholder="Lyon"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>
                  </div>
                </section>

                {/* Identity Document */}
                <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 md:p-5 space-y-3 md:space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 md:pb-2.5 border-b border-[var(--border)]">
                    <IdCard className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <h2 className="text-sm font-bold text-[var(--foreground)]">
                      {L(
                        'Pièce d’identité (Livre de police)',
                        'Удостоверение личности (Livre de police)',
                        'Անձը հաստատող փաստաթուղթ',
                        'პირადობის დამადასტურებელი დოკუმენტი'
                      )}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Type de document', 'Вид документа', 'Փաստաթղթի տեսակ', 'დოკუმენტის ტიპი')}
                      </label>
                      <ThemedSelect
                        testId="client-iddoc-type-select"
                        ariaLabel="Type de document"
                        value={idDocType}
                        onChange={(val) => setIdDocType(val)}
                        options={[
                          {
                            value: '',
                            label: L('— Sélectionner —', '— Выбрать —', '— Ընտրել —', '— არჩევა —'),
                          },
                          ...IDENTITY_DOC_TYPES.map((dt) => ({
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
                        data-testid="client-iddoc-number-input"
                        {...getNoAutofillProps('client-iddoc-number', 'sensitive')}
                        value={idDocNumber}
                        onChange={(e) => setIdDocNumber(e.target.value)}
                        placeholder="21AB12345"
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
                        testId="client-iddoc-date-input"
                        fieldKey="client-iddoc-date"
                        value={idDocIssueDate}
                        onChange={(iso) => setIdDocIssueDate(iso)}
                        onRawInputChange={(raw) => setIdDocIssueDateRaw(raw)}
                        className="w-full pl-3 pr-9 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Délivré par', 'Кем выдан', 'Ում կողմից է տրվել', 'ვის მიერ არის გაცემული')}
                      </label>
                      <input
                        type="text"
                        data-testid="client-iddoc-issuer-input"
                        {...getNoAutofillProps('client-iddoc-issuer', 'sensitive')}
                        value={idDocIssuer}
                        onChange={(e) => setIdDocIssuer(e.target.value)}
                        placeholder="Préfecture du Rhône..."
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>
                  </div>
                </section>
              </>
            ) : (
              <>
                <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 md:p-5 space-y-3 md:space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 md:pb-2.5 border-b border-[var(--border)]">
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

                  {/* French Company Lookup (API Gouv) */}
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
                      <div className="relative flex-1 min-w-0">
                        <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          data-testid="client-api-gouv-input"
                          {...getNoAutofillProps('client-api-gouv-query', 'sensitive')}
                          value={companySearchQuery}
                          onChange={(e) => setCompanySearchQuery(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleSearchFrenchCompany();
                            }
                          }}
                          placeholder={L(
                            'Ex. Transport Express ou 912 345 678...',
                            'Напр. Auto Express или номер SIRET...',
                            'Օրինակ՝ Auto Express կամ SIRET...',
                            'მაგ. Auto Express ან SIRET...'
                          )}
                          className="w-full pl-8 pr-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                        />
                      </div>
                      <button
                        type="button"
                        data-testid="client-api-gouv-btn"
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
                        data-testid="client-api-gouv-results"
                        className="mt-1.5 max-h-52 overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--background)] divide-y divide-[var(--border)] shadow-lg"
                      >
                        {companySearchResults.map((res, idx) => (
                          <button
                            key={`${res.siret || res.siren}-${idx}`}
                            type="button"
                            data-testid={`client-api-gouv-result-${idx}`}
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
                            'Aucune entreprise trouvée via API Gouv. Remplissez les champs manuellement.',
                            'Ничего не найдено в API Gouv — заполните название и SIRET вручную.',
                            'Ոչինչ չի գտնվել։ Լրացրեք տվյալները ձեռքով։',
                            'ვერაფერი მოიძებნა — შეავსეთ ველები ხელით.'
                          )}
                        </p>
                      )}
                  </div>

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
                        data-testid="client-company-name-input"
                        {...getNoAutofillProps('client-company-name', 'sensitive')}
                        value={companyName}
                        onChange={(e) => setCompanyName(e.target.value)}
                        placeholder="Ex. Transport Express SAS"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Numéro SIRET', 'SIRET', 'SIRET համար', 'SIRET ნომერი')}
                      </label>
                      <input
                        type="text"
                        data-testid="client-siret-input"
                        {...getNoAutofillProps('client-siret', 'sensitive')}
                        value={siret}
                        onChange={(e) => {
                          setSiret(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="912 345 678 00019"
                        className={`w-full px-3 py-2 rounded-xl bg-[var(--background)] border text-xs font-mono tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 ${
                          duplicateSiretClient
                            ? 'border-[var(--ag-expense-color)] ring-1 ring-[var(--ag-expense-color)]/30 focus:ring-[var(--ag-expense-color)]'
                            : 'border-[var(--border)] focus:ring-[var(--primary)]'
                        }`}
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L(
                          'N° TVA intracommunautaire',
                          'Номер НДС (TVA)',
                          'ԱԱՀ համար (TVA)',
                          'დღგ ნომერი (TVA)'
                        )}
                      </label>
                      <input
                        type="text"
                        data-testid="client-vat-input"
                        {...getNoAutofillProps('client-vat', 'sensitive')}
                        value={vatNumber}
                        onChange={(e) => setVatNumber(e.target.value)}
                        placeholder="FR12345678901"
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-mono tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>
                  </div>

                  {duplicateSiretClient && duplicateSiretWarning && (
                    <div
                      ref={siretDuplicateRef}
                      role="alert"
                      data-testid="client-duplicate-siret-warning"
                      className="rounded-xl border border-[var(--ag-expense-color)]/45 bg-[var(--ag-expense-color)]/10 p-3 space-y-2.5"
                    >
                      <div className="flex items-start gap-2">
                        <AlertCircle className="w-4 h-4 text-[var(--ag-expense-color)] shrink-0 mt-0.5" />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-bold text-[var(--ag-expense-color)]">
                              {duplicateSiretWarning.title}
                            </span>
                            {duplicateSiretClient.siret && (
                              <span className="px-2 py-0.5 rounded-md bg-[var(--background)]/80 border border-[var(--ag-expense-color)]/30 text-[11px] font-mono font-bold text-[var(--foreground)]">
                                {duplicateSiretClient.siret}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[var(--foreground)] leading-relaxed">
                            {duplicateSiretWarning.message}
                          </p>
                        </div>
                      </div>

                      {(onOpenExistingClient || onGoToExistingClientInList) && (
                        <div className="flex flex-wrap items-center gap-2 pl-6">
                          {onOpenExistingClient && (
                            <button
                              type="button"
                              data-testid="duplicate-client-edit-btn"
                              onClick={() => onOpenExistingClient(duplicateSiretClient)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--card)] hover:bg-[var(--surface-muted)] border border-[var(--ag-expense-color)]/35 text-xs font-bold text-[var(--foreground)] transition cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                              <span>
                                {L(
                                  'Modifier ce client',
                                  'Редактировать клиента',
                                  'Խմբագրել հաճախորդին',
                                  'კლიენტის რედაქტირება'
                                )}
                              </span>
                            </button>
                          )}
                          {onGoToExistingClientInList && (
                            <button
                              type="button"
                              data-testid="duplicate-client-locate-btn"
                              onClick={() => onGoToExistingClientInList(duplicateSiretClient)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--background)] hover:bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
                            >
                              <span>
                                {L(
                                  'Voir dans la liste',
                                  'Перейти к клиенту',
                                  'Անցնել հաճախորդին',
                                  'კლიენტზე გადასվლა'
                                )}
                              </span>
                              <ArrowRight className="w-3.5 h-3.5 text-[var(--muted-foreground)] shrink-0" />
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Company Representative */}
                <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 md:p-5 space-y-3 md:space-y-3.5">
                  <div className="flex items-center gap-2 pb-2 md:pb-2.5 border-b border-[var(--border)]">
                    <IdCard className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <h2 className="text-sm font-bold text-[var(--foreground)]">
                      {L(
                        'Représentant / Contact principal',
                        'Представитель компании',
                        'Ընկերության ներկայացուցիչ',
                        'კომპანიის წარმომადგენელი'
                      )}
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Nom du représentant', 'Фамилия представителя', 'Ազգանուն', 'გვარი')}
                      </label>
                      <input
                        type="text"
                        data-testid="client-rep-lastname-input"
                        {...getNoAutofillProps('client-rep-lastname', 'sensitive')}
                        value={repLastName}
                        onChange={(e) => setRepLastName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Prénom du représentant', 'Имя представителя', 'Անուն', 'სახელი')}
                      </label>
                      <input
                        type="text"
                        data-testid="client-rep-firstname-input"
                        {...getNoAutofillProps('client-rep-firstname', 'sensitive')}
                        value={repFirstName}
                        onChange={(e) => setRepFirstName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                        {L('Qualité / Fonction', 'Должность / роль', 'Պաշտոն', 'თანამდებობა')}
                      </label>
                      <input
                        type="text"
                        data-testid="client-rep-role-input"
                        {...getNoAutofillProps('client-rep-role', 'sensitive')}
                        value={repRole}
                        onChange={(e) => setRepRole(e.target.value)}
                        placeholder="Gérant, Président, Acheteur flotte..."
                        className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                      />
                    </div>
                  </div>
                </section>
              </>
            )}
          </div>

          {/* RIGHT COLUMN: Address, Contacts & Notes */}
          <div className="xl:col-span-6 space-y-3 md:space-y-4">
            <section className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3.5 md:p-5 space-y-3 md:space-y-3.5">
              <div className="flex items-center gap-2 pb-2 md:pb-2.5 border-b border-[var(--border)]">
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
                <div className="sm:col-span-2 grid grid-cols-2 sm:grid-cols-12 gap-2.5 items-end">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="client-street-number-input"
                      className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1"
                    >
                      {L('N°', '№ дома', 'Տան №', '№')}
                    </label>
                    <input
                      id="client-street-number-input"
                      type="text"
                      data-testid="client-street-number-input"
                      {...getNoAutofillProps('client-street-number', 'sensitive')}
                      value={streetNumber}
                      onChange={(e) => setStreetNumber(e.target.value)}
                      placeholder="14"
                      className="w-full h-[38px] px-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="client-street-extension-input"
                      className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1"
                    >
                      {L('Extension', 'Корпус', 'Կցորդ', 'დამატ.')}
                    </label>
                    <input
                      id="client-street-extension-input"
                      type="text"
                      data-testid="client-street-extension-input"
                      {...getNoAutofillProps('client-street-extension', 'sensitive')}
                      value={streetExtension}
                      onChange={(e) => setStreetExtension(e.target.value)}
                      placeholder="bis"
                      className="w-full h-[38px] px-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="client-street-type-select"
                      className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1"
                    >
                      {L('Type de voie', 'Тип улицы', 'Փողոցի տիպ', 'ქუჩის ტიპი')}
                    </label>
                    <ThemedSelect
                      id="client-street-type-select"
                      testId="client-street-type-select"
                      ariaLabel={L('Type de voie', 'Тип улицы', 'Փողոցի տիպ', 'ქუჩის ტიპი')}
                      value={streetType}
                      onChange={setStreetType}
                      options={[
                        {
                          value: '',
                          label: L('— Choisir —', '— Выбрать —', '— Ընտրել —', '— არჩევა —'),
                        },
                        ...CERFA_STREET_TYPES.map((st) => ({ value: st, label: st })),
                      ]}
                      triggerClassName="w-full h-[38px] px-2.5 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)]"
                    />
                  </div>

                  <div className="col-span-2 sm:col-span-4">
                    <label
                      htmlFor="client-street-name-input"
                      className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1"
                    >
                      {L('Nom de la voie', 'Улица', 'Փողոցի անվանում', 'ქუჩის დასახელება')}
                    </label>
                    <input
                      id="client-street-name-input"
                      type="text"
                      data-testid="client-address-input"
                      {...getNoAutofillProps('client-street-name', 'sensitive')}
                      value={streetName}
                      onChange={(e) => setStreetName(e.target.value)}
                      placeholder={L(
                        'ex. des Lilas',
                        'напр. Сиреневая',
                        'օր.՝ Աբովյան',
                        'მაგ. რუსთაველის'
                      )}
                      className="w-full h-[38px] px-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L('Code postal', 'Почтовый индекс', 'Փոստային ինդեքս', 'საფოსტო ინდექსი')}
                  </label>
                  <input
                    type="text"
                    data-testid="client-postal-code-input"
                    {...getNoAutofillProps('client-postal-code', 'sensitive')}
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="69003"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs tabular-nums text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L('Ville', 'Город', 'Քաղաք', 'ქალაქი')}
                  </label>
                  <input
                    type="text"
                    data-testid="client-city-input"
                    {...getNoAutofillProps('client-city', 'sensitive')}
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Lyon"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L('Pays', 'Страна', 'Երկիր', 'ქვეყანა')}
                  </label>
                  <input
                    type="text"
                    data-testid="client-country-input"
                    {...getNoAutofillProps('client-country', 'sensitive')}
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="France"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {t('phone')}
                  </label>
                  <input
                    type="text"
                    data-testid="client-phone-input"
                    {...getNoAutofillProps('client-phone', 'sensitive')}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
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
                    data-testid="client-email-input"
                    {...getNoAutofillProps('client-email', 'sensitive')}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="client@exemple.fr"
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-[var(--secondary-foreground)] mb-1">
                    {L(
                      'Notes (optionnel)',
                      'Заметки (опционально)',
                      'Նշումներ (ոչ պարտադիր)',
                      'შენიშვნები (არასავალდებულო)'
                    )}
                  </label>
                  <textarea
                    rows={3}
                    data-testid="client-notes-input"
                    {...getNoAutofillProps('client-notes', 'sensitive')}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                  />
                </div>
              </div>
            </section>
          </div>
        </div>

        {/* Bottom Action Bar */}
        <div
          data-testid="client-form-action-bar"
          className="flex flex-col md:flex-row md:items-center justify-between gap-2.5 md:gap-3 p-3.5 md:p-4 md:px-5 rounded-[var(--ag-card-radius)] bg-[var(--card)] border border-[var(--border)] shadow-sm scroll-mb-24"
        >
          <div className="text-xs text-[var(--muted-foreground)]">
            {L(
              'Les champs marqués * sont obligatoires.',
              'Поля со звёздочкой * обязательны для заполнения.',
              '*-ով նշված դաշտերը պարտադիր են։',
              '*-ით მონიშნული ველები სავალდებულოა.'
            )}
          </div>
          <div className="grid grid-cols-2 gap-2 md:flex md:items-center md:justify-end md:gap-2.5 md:shrink-0">
            <button
              type="button"
              data-testid="client-form-cancel-btn"
              onClick={onCancel}
              className="w-full md:w-auto min-h-[40px] md:min-h-0 flex items-center justify-center px-3 py-2 md:px-4 md:py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:opacity-90 transition cursor-pointer text-center"
            >
              {t('cancelBtn')}
            </button>
            <button
              type="submit"
              data-testid="save-client-btn"
              disabled={isSaving}
              className="w-full md:w-auto min-h-[40px] md:min-h-0 flex items-center justify-center px-3 py-2 md:px-5 md:py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition cursor-pointer disabled:opacity-60 text-center leading-tight md:leading-normal"
            >
              {isSaving
                ? L('Enregistrement...', 'Сохранение...', 'Պահպանում...', 'შენახვა...')
                : editingClient
                ? L(
                    'Enregistrer les modifications',
                    'Сохранить изменения',
                    'Պահպանել փոփոխությունները',
                    'ცვლილებების შენახვა'
                  )
                : L(
                    'Créer le client',
                    'Создать клиента',
                    'Ստեղծել հաճախորդ',
                    'კლიენტის შექმნა'
                  )}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};
