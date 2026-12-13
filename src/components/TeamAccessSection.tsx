import React, { useEffect, useState } from 'react';
import {
  Users,
  UserPlus,
  KeyRound,
  Lock,
  Unlock,
  Trash2,
  ShieldCheck,
  ShieldAlert,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Car,
  Edit3,
  FileText,
  Calendar,
  Wallet,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { TeamMemberRecord, TeamPermissions } from '../types/garage';
import {
  createTeamEmployee,
  deleteTeamEmployee,
  subscribeTeamMembers,
  updateTeamEmployee,
} from '../services/teamService';
import {
  DEFAULT_TEAM_PERMISSIONS,
  isFirestorePermissionDeniedError,
  normalizeTeamPermissions,
} from '../utils/teamAccess';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';

interface TeamAccessSectionProps {
  ownerUid: string;
  ownerEmail?: string | null;
  ownerDisplayName?: string;
  garageId: string;
  garageName?: string;
}

export const TeamAccessSection: React.FC<TeamAccessSectionProps> = ({
  ownerUid,
  ownerEmail,
  ownerDisplayName,
  garageId,
  garageName,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });

  const [members, setMembers] = useState<TeamMemberRecord[]>([]);
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [draftPermissions, setDraftPermissions] = useState<TeamPermissions>(
    DEFAULT_TEAM_PERMISSIONS
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const [editingPassword, setEditingPassword] = useState(false);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const mapServiceError = (err: unknown): string => {
    const code = err instanceof Error ? err.message : String(err);
    if (code.includes('INVALID_EMPLOYEE_EMAIL')) {
      return L(
        'Adresse e-mail invalide.',
        'Введите корректный email сотрудника.',
        'Մուտքագրեք ճիշտ էլ. փոստ։',
        'შეიყვანეთ სწორი ელფოსტა.'
      );
    }
    if (code.includes('INVALID_EMPLOYEE_PASSWORD')) {
      return L(
        'Le mot de passe doit contenir au moins 6 caractères.',
        'Пароль сотрудника должен содержать минимум 6 символов.',
        'Գաղտնաբառը պետք է լինի առնվազն 6 նիշ։',
        'პაროლი უნდა შეიცავდეს მინიმუმ 6 სიმბოლოს.'
      );
    }
    if (code.includes('EMPLOYEE_EMAIL_MATCHES_OWNER')) {
      return L(
        "L'e-mail de l'employé doit être différent de celui du propriétaire.",
        'Email сотрудника должен отличаться от email владельца.',
        'Աշխատակցի էլ. փոստը պետք է տարբերվի սեփականատիրոջ էլ. փոստից։',
        'თანამშრომლის ელფოსტა უნდა განსხვავდებოდეს მფლობელის ელფოსტისგან.'
      );
    }
    if (code.includes('EMPLOYEE_EMAIL_IN_USE')) {
      return L(
        'Cet e-mail est déjà utilisé par un autre garage.',
        'Этот email уже привязан к другому гаражу.',
        'Այս էլ. փոստը արդեն կցված է մեկ այլ ավտոսրահի։',
        'ეს ელფოსტა უკვე მიბმულია სხვა გარაჟზე.'
      );
    }
    if (isFirestorePermissionDeniedError(err)) {
      return L(
        'Permissions Firestore insuffisantes (permission-denied) pour lire ou enregistrer le compte employé.',
        'Недостаточно прав Firestore (permission-denied) для чтения или сохранения аккаунта сотрудника.',
        'Firestore-ի թույլտվությունները բավարար չեն (permission-denied) աշխատակցի հաշիվը կարդալու կամ պահպանելու համար։',
        'Firestore-ის უფლებები არასაკმარისია (permission-denied) თანამშრომლის ანგარიშის წასაკითხად ან შესანახად.'
      );
    }
    return L(
      'Impossible de lire ou mettre à jour le compte employé dans Firestore.',
      'Не удалось прочитать или сохранить аккаунт сотрудника в базе данных.',
      'Չհաջողվեց կարդալ կամ պահպանել աշխատակցի հաշիվը։',
      'თანამშრომლის ანგარიშის წაკითხვა ან შენახვა ვერ მოხერխდა.'
    );
  };

  useEffect(() => {
    if (!ownerUid) return;
    return subscribeTeamMembers(
      ownerUid,
      (list) => {
        setLoadError(null);
        setMembers(list);
      },
      (err) => {
        setLoadError(mapServiceError(err));
      }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ownerUid, lang]);

  const activeEmployee =
    (selectedMemberId ? members.find((m) => m.id === selectedMemberId) : null) || members[0] || null;

  const displayedFeedback = feedback || (loadError ? { type: 'error' as const, text: loadError } : null);

  const handleCreateEmployee = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setIsSubmitting(true);
    try {
      await createTeamEmployee({
        ownerUid,
        ownerEmail: ownerEmail || undefined,
        ownerDisplayName,
        garageId,
        garageName,
        email: emailInput,
        displayName: nameInput,
        password: passwordInput,
        permissions: draftPermissions,
      });
      setNameInput('');
      setEmailInput('');
      setPasswordInput('');
      setDraftPermissions(DEFAULT_TEAM_PERMISSIONS);
      setFeedback({
        type: 'success',
        text: L(
          'Compte employé créé. Il peut maintenant se connecter avec son e-mail et son mot de passe.',
          'Аккаунт сотрудника создан. Теперь он может входить по своему email и паролю.',
          'Աշխատակցի հաշիվը ստեղծված է։ Նա կարող է մուտք գործել իր էլ. փոստով և գաղտնաբառով։',
          'თანამშრომლის ანგარიში შეიქმნა. მას შეუძლია შესვლა თავისი ელფოსტითა და პაროლით.'
        ),
      });
    } catch (err) {
      setFeedback({ type: 'error', text: mapServiceError(err) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePermission = async (key: keyof TeamPermissions) => {
    if (!activeEmployee) return;
    setFeedback(null);
    const current = normalizeTeamPermissions(activeEmployee.permissions);
    const nextValue = !current[key];
    try {
      await updateTeamEmployee(ownerUid, activeEmployee.id, {
        permissions: { ...current, [key]: nextValue },
      });
    } catch (err) {
      setFeedback({ type: 'error', text: mapServiceError(err) });
    }
  };

  const handleToggleBlocked = async () => {
    if (!activeEmployee) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      const nextBlocked = !activeEmployee.blocked;
      await updateTeamEmployee(ownerUid, activeEmployee.id, { blocked: nextBlocked });
      setFeedback({
        type: 'success',
        text: nextBlocked
          ? L(
              'Accès employé bloqué.',
              'Доступ сотрудника заблокирован.',
              'Աշխատակցի մուտքը արգելափակված է։',
              'თანამშრომლის წვდომა დაბლოკილია.'
            )
          : L(
              'Accès employé réactivé.',
              'Доступ сотрудника разблокирован.',
              'Աշխատակցի մուտքը վերականգնված է։',
              'თანამშრომლის წვდომა აღდგენილია.'
            ),
      });
    } catch (err) {
      setFeedback({ type: 'error', text: mapServiceError(err) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeEmployee) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      await updateTeamEmployee(ownerUid, activeEmployee.id, {
        newPassword: newPasswordInput,
      });
      setNewPasswordInput('');
      setEditingPassword(false);
      setFeedback({
        type: 'success',
        text: L(
          'Mot de passe employé mis à jour.',
          'Пароль сотрудника успешно обновлён.',
          'Աշխատակցի գաղտնաբառը թարմացված է։',
          'თანამშრომლის პაროლი განახლდა.'
        ),
      });
    } catch (err) {
      setFeedback({ type: 'error', text: mapServiceError(err) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteEmployee = async () => {
    if (!activeEmployee) return;
    setFeedback(null);
    setIsSubmitting(true);
    try {
      await deleteTeamEmployee(ownerUid, activeEmployee.id, activeEmployee.email);
      setSelectedMemberId(null);
      setConfirmDelete(false);
      setEditingPassword(false);
      setFeedback({
        type: 'success',
        text: L(
          'Compte employé supprimé.',
          'Аккаунт сотрудника удалён. Вы можете создать новый при необходимости.',
          'Աշխատակցի հաշիվը ջնջված է։',
          'თანამშრომლის ანგარიში წაშლილია.'
        ),
      });
    } catch (err) {
      setFeedback({ type: 'error', text: mapServiceError(err) });
    } finally {
      setIsSubmitting(false);
    }
  };

  const permissionItems: {
    key: keyof TeamPermissions;
    icon: React.ComponentType<{ className?: string }>;
    title: string;
    desc: string;
  }[] = [
    {
      key: 'canAddVehicles',
      icon: Car,
      title: L(
        'Ajouter de nouveaux véhicules',
        'Добавление новых авто',
        'Նոր մեքենաների ավելացում',
        'ახალი ავტომობილების დამატება'
      ),
      desc: L(
        "Autorise la création de fiches véhicules dans l'inventaire.",
        'Позволяет добавлять новые автомобили в базу гаража.',
        'Թույլ է տալիս ավելացնել նոր մեքենաներ։',
        'საშუალებას აძლევს დაამატოს ახალი ავტომობილები.'
      ),
    },
    {
      key: 'canEditAndSellVehicles',
      icon: Edit3,
      title: L(
        'Modifier les véhicules et enregistrer les ventes',
        'Редактирование авто и оформление продажи',
        'Խմբագրում և վաճառքի ձևակերպում',
        'ავტომობილების რედაქტირება და გაყიდვა'
      ),
      desc: L(
        'Autorise le changement de statut, la modification de fiche et la vente.',
        'Позволяет менять статус, редактировать карточку авто и оформлять продажу.',
        'Թույլ է տալիս փոխել կարգավիճակը և գրանցել վաճառք։',
        'სტატუსის შეცვლა, რედაქტირება და გაყიდვის გაფორმება.'
      ),
    },
    {
      key: 'canDeleteVehicles',
      icon: Trash2,
      title: L(
        'Supprimer des véhicules',
        'Удаление автомобилей',
        'Մեքենաների ջնջում',
        'ავტომობილების წაშლა'
      ),
      desc: L(
        'Désactivé par défaut pour éviter toute suppression accidentelle.',
        'По умолчанию выключено для защиты базы от случайного удаления.',
        'Լռելյայն անջատված է՝ պատահական ջնջումից խուսափելու համար։',
        'ნაგულისხმევად გამორთულია ბაზის დასაცავად.'
      ),
    },
    {
      key: 'canCreateDocsAndWarranty',
      icon: FileText,
      title: L(
        'Facturation (Devis / Facture / ODR) & Garanties',
        'Создание счетов (Devis / Facture / ODR) и гарантий',
        'Փաստաթղթերի (Devis / Facture / ODR) և երաշխիքների ստեղծում',
        'დოკუმენტების (Devis / Facture / ODR) და გარანტიების შექმნა'
      ),
      desc: L(
        'Autorise la génération de devis, factures, ordres de réparation et certificats de garantie.',
        'Доступ к разделу счетов/Devis и оформлению гарантии на авто.',
        'Թույլ է տալիս ստեղծել հաշիվներ և երաշխիքներ։',
        'წვდომა ინვოისებზე და გარანტიის გაფორმებაზე.'
      ),
    },
    {
      key: 'canUseChecklistAndReminders',
      icon: Calendar,
      title: L(
        'Check-list véhicule & Rappels',
        'Чек-лист авто и Напоминания',
        'Ավտոյի չեք-լիստ և Հիշեցումներ',
        'ჩეკ-ლისტი და შეხსენებები'
      ),
      desc: L(
        'Autorise la gestion des tâches/contrôles véhicule et du calendrier des rappels.',
        'Позволяет отмечать пункты чек-листа и работать с календарём напоминаний.',
        'Թույլ է տալիս կառավարել չեք-լիստը և հիշեցումները։',
        'საშუალებას აძლევს მართოს ჩეკ-ლისტი და შეხსენებები.'
      ),
    },
  ];

  const currentPermissions = activeEmployee
    ? normalizeTeamPermissions(activeEmployee.permissions)
    : draftPermissions;

  const renderSwitch = (checked: boolean, onToggle: () => void, testId: string, accentAmber = false) => (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      data-testid={testId}
      onClick={onToggle}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
        checked
          ? 'bg-[var(--primary)] border-[var(--primary)]'
          : 'bg-[var(--surface-muted)] border-[var(--border)]'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? 'translate-x-5.5' : 'translate-x-1'
        }`}
      />
    </button>
  );

  return (
    <div data-testid="settings-team-section" className="space-y-5">
      {/* Architecture Header Banner */}
      <div className="p-4 rounded-2xl bg-[var(--card)] border border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[var(--primary)] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[var(--foreground)]">
                {L(
                  'Équipe / Accès employé',
                  'Команда / Доступ сотрудника',
                  'Թիմ / Աշխատակցի մուտք',
                  'გუნდი / თანამშრომლის წვდომა'
                )}
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-[var(--primary)]/15 border border-[var(--primary)]/30 text-[10px] font-bold text-[var(--primary)]">
                {L(
                  '1 abonnement = 2 accès',
                  '1 подписка = 2 входа (Владелец + Сотрудник)',
                  '1 բաժանորդագրություն = 2 մուտք',
                  '1 გამოწერა = 2 წვდომა'
                )}
              </span>
            </div>
            <p className="text-xs text-[var(--muted-foreground)] mt-1">
              {L(
                "Créez un accès séparé (e-mail + mot de passe) lié à votre garage. L'employé se connecte depuis l'écran de connexion standard.",
                'Создайте отдельный вход (email + пароль), привязанный к вашему гаражу. Сотрудник входит через стандартную форму входа.',
                'Ստեղծեք առանձին մուտք (էլ. փոստ + գաղտնաբառ)՝ կապված ձեր ավտոսրահին։',
                'შექმენით ცალკე შესვლა (ელფოსტა + პაროლი), რომელიც მიბმულია თქვენს გარაჟზე.'
              )}
            </p>
          </div>
        </div>
      </div>

      {displayedFeedback && (
        <div
          data-testid="team-feedback-banner"
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
            displayedFeedback.type === 'success'
              ? 'bg-[var(--ag-profit-color)]/10 border-[var(--ag-profit-color)]/30 text-[var(--ag-profit-color)]'
              : 'bg-[var(--ag-expense-color)]/10 border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)]'
          }`}
        >
          {displayedFeedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{displayedFeedback.text}</span>
        </div>
      )}

      {members.length > 1 && (
        <div className="flex flex-wrap items-center gap-2">
          {members.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedMemberId(m.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                activeEmployee?.id === m.id
                  ? 'bg-[var(--primary)]/15 border-[var(--primary)]/40 text-[var(--primary)]'
                  : 'bg-[var(--card)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]'
              }`}
            >
              {m.displayName} ({m.email})
            </button>
          ))}
        </div>
      )}

      {!activeEmployee ? (
        /* Create Employee Form */
        <form
          onSubmit={handleCreateEmployee}
          autoComplete="off"
          className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4"
        >
          <div className="flex items-center gap-2 text-sm font-bold text-[var(--foreground)]">
            <UserPlus className="w-4 h-4 text-[var(--primary)]" />
            <span>
              {L(
                'Créer un compte employé',
                'Создать аккаунт сотрудника',
                'Ստեղծել աշխատակցի հաշիվ',
                'თანამშრომლის ანგარიშის შექმნა'
              )}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                {L('Nom / Prénom', 'Имя сотрудника', 'Անուն', 'სახელი')}
              </label>
              <input
                type="text"
                required
                data-testid="team-create-name"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder={L('ex. Marc Dupont', 'например: Алексей', 'օր.՝ Արամ', 'მაგ. გიორგი')}
                className="w-full h-9 px-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                {L('E-mail de connexion', 'Email для входа', 'Մուտքի էլ. փոստ', 'შესვლის ელფოსტა')}
              </label>
              <input
                type="email"
                required
                autoComplete="off"
                data-testid="team-create-email"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                placeholder="employe@garage.fr"
                className="w-full h-9 px-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1">
                {L('Mot de passe (min. 6 car.)', 'Пароль (мин. 6 симв.)', 'Գաղտնաբառ (նվազ. 6)', 'პაროლი (მინ. 6 სიმბ.)')}
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  autoComplete="new-password"
                  data-testid="team-create-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-9 pl-3 pr-9 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                  aria-label="Toggle password visibility"
                >
                  {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-[var(--border)] space-y-2.5">
            <div className="text-xs font-bold text-[var(--secondary-foreground)]">
              {L(
                "Droits initiaux de l'employé",
                'Начальные права доступа сотрудника',
                'Աշխատակցի սկզբնական իրավունքները',
                'თანამშრომლის საწყისი უფლებები'
              )}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {permissionItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.key}
                    className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-[var(--muted-foreground)] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--foreground)]">{item.title}</div>
                        <div className="text-[11px] text-[var(--muted-foreground)] leading-snug">{item.desc}</div>
                      </div>
                    </div>
                    {renderSwitch(
                      draftPermissions[item.key],
                      () =>
                        setDraftPermissions((prev) => ({
                          ...prev,
                          [item.key]: !prev[item.key],
                        })),
                      `team-draft-perm-${item.key}`
                    )}
                  </div>
                );
              })}
            </div>

            {/* Highlighted Owner Finance Visibility Switch */}
            <div className="p-3.5 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/30 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Wallet className="w-4 h-4 text-[var(--primary)] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--primary)]">
                    {L(
                      'Afficher les indicateurs financiers du propriétaire',
                      'Показывать финансовые показатели владельца',
                      'Ցույց տալ սեփականատիրոջ ֆինանսական ցուցանիշները',
                      'მფლობელის ფინანսური მაჩვენებლების ჩვენება'
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--secondary-foreground)] mt-0.5">
                    {L(
                      "Désactivé par défaut : l'employé ne voit ni les prix d'achat, ni les marges/bénéfices, ni vos dépenses.",
                      'По умолчанию выключено: сотрудник не видит цены закупки авто, общую прибыль/маржу и ваши расходы.',
                      'Լռելյայն անջատված է․ աշխատակիցը չի տեսնում գնման գները, շահույթը և ձեր ծախսերը։',
                      'ნაგულისხმევად გამორთულია: თანამშრომელი ვერ ხედავს შესყიდვის ფასებს, მოგებას და თქვენს ხარჯებს.'
                    )}
                  </div>
                </div>
              </div>
              {renderSwitch(
                draftPermissions.canViewOwnerFinances,
                () =>
                  setDraftPermissions((prev) => ({
                    ...prev,
                    canViewOwnerFinances: !prev.canViewOwnerFinances,
                  })),
                'team-draft-perm-canViewOwnerFinances',
                true
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="team-create-submit-btn"
              className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              {isSubmitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span>
                {L(
                  'Créer le compte employé',
                  'Создать аккаунт сотрудника',
                  'Ստեղծել աշխատակցի հաշիվ',
                  'თანამშრომლის შექმნა'
                )}
              </span>
            </button>
          </div>
        </form>
      ) : (
        /* Existing Employee Card & Flexible Permissions */
        <div className="space-y-4">
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div
                  className={`w-10 h-10 rounded-xl flex items-center justify-center border shrink-0 ${
                    activeEmployee.blocked
                      ? 'bg-[var(--ag-expense-color)]/15 border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)]'
                      : 'bg-[var(--ag-profit-color)]/15 border-[var(--ag-profit-color)]/30 text-[var(--ag-profit-color)]'
                  }`}
                >
                  {activeEmployee.blocked ? (
                    <ShieldAlert className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-[var(--foreground)] truncate">
                      {activeEmployee.displayName}
                    </span>
                    <span
                      data-testid="team-employee-status-badge"
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                        activeEmployee.blocked
                          ? 'bg-[var(--ag-expense-color)]/15 border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)]'
                          : 'bg-[var(--ag-profit-color)]/15 border-[var(--ag-profit-color)]/30 text-[var(--ag-profit-color)]'
                      }`}
                    >
                      {activeEmployee.blocked
                        ? L('Bloqué', 'Заблокирован', 'Արգելափակված է', 'დაბლოკილია')
                        : L('Actif', 'Активен', 'Ակտիվ է', 'აქტიურია')}
                    </span>
                  </div>
                  <div className="text-xs text-[var(--muted-foreground)] truncate">{activeEmployee.email}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="team-change-password-toggle"
                  onClick={() => {
                    setEditingPassword((v) => !v);
                    setConfirmDelete(false);
                  }}
                  className="h-8 px-3 rounded-xl text-xs font-semibold bg-[var(--surface-muted)] hover:opacity-90 text-[var(--foreground)] border border-[var(--border)] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {L('Changer mot de passe', 'Сменить пароль', 'Փոխել գաղտնաբառը', 'პაროლის შეცვლა')}
                  </span>
                </button>

                <button
                  type="button"
                  data-testid="team-toggle-block-btn"
                  disabled={isSubmitting}
                  onClick={handleToggleBlocked}
                  className={`h-8 px-3 rounded-xl text-xs font-semibold border inline-flex items-center gap-1.5 cursor-pointer ${
                    activeEmployee.blocked
                      ? 'bg-[var(--ag-profit-color)]/15 hover:bg-[var(--ag-profit-color)]/25 text-[var(--ag-profit-color)] border-[var(--ag-profit-color)]/30'
                      : 'bg-[var(--warning)]/15 hover:bg-[var(--warning)]/25 text-[var(--warning)] border-[var(--warning)]/30'
                  }`}
                >
                  {activeEmployee.blocked ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>{L('Débloquer', 'Разблокировать', 'Ապաարգելափակել', 'განბლოკვა')}</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>{L('Bloquer', 'Заблокировать', 'Արգելափակել', 'დაბლოკვა')}</span>
                    </>
                  )}
                </button>

                {!confirmDelete ? (
                  <button
                    type="button"
                    data-testid="team-delete-employee-btn"
                    onClick={() => {
                      setConfirmDelete(true);
                      setEditingPassword(false);
                    }}
                    className="h-8 px-3 rounded-xl text-xs font-semibold bg-[var(--ag-expense-color)]/10 hover:bg-[var(--ag-expense-color)]/20 text-[var(--ag-expense-color)] border border-[var(--ag-expense-color)]/30 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="h-8 px-2.5 rounded-xl text-xs bg-[var(--surface-muted)] text-[var(--secondary-foreground)] border border-[var(--border)] cursor-pointer"
                    >
                      {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                    </button>
                    <button
                      type="button"
                      data-testid="team-confirm-delete-employee-btn"
                      disabled={isSubmitting}
                      onClick={handleDeleteEmployee}
                      className="h-8 px-3 rounded-xl text-xs font-bold bg-red-600 hover:bg-red-500 text-white cursor-pointer"
                    >
                      {L('Confirmer', 'Подтвердить', 'Հաստատել', 'დადასტურება')}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {editingPassword && (
              <form
                onSubmit={handleSaveNewPassword}
                className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] flex flex-wrap items-end gap-2.5"
              >
                <div className="flex-1 min-w-[200px]">
                  <label className="block text-[11px] font-semibold text-[var(--secondary-foreground)] mb-1">
                    {L(
                      'Nouveau mot de passe employé (min. 6 car.)',
                      'Новый пароль сотрудника (мин. 6 символов)',
                      'Նոր գաղտնաբառ (նվազագույնը 6 նիշ)',
                      'ახალი პაროლი (მინ. 6 სიმბოლო)'
                    )}
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      autoComplete="new-password"
                      data-testid="team-new-password-input"
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      placeholder="••••••••"
                      className="w-full h-9 pl-3 pr-9 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    >
                      {showNewPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  data-testid="team-save-password-btn"
                  className="h-9 px-4 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] cursor-pointer"
                >
                  {L('Enregistrer', 'Сохранить пароль', 'Պահպանել', 'შენახვა')}
                </button>
              </form>
            )}
          </div>

          {/* Flexible Permissions Matrix */}
          <div className="p-4 sm:p-5 rounded-2xl bg-[var(--card)] border border-[var(--border)] space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--primary)]" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--secondary-foreground)]">
                {L(
                  "Permissions d'accès de l'employé",
                  'Гибкие права доступа сотрудника',
                  'Աշխատակցի մուտքի իրավունքներ',
                  'თანამშრომლის წვდომის უფლებები'
                )}
              </h4>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {permissionItems.map((item) => {
                const Icon = item.icon;
                const enabled = currentPermissions[item.key];
                return (
                  <div
                    key={item.key}
                    className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] flex items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-[var(--muted-foreground)] mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--foreground)]">{item.title}</div>
                        <div className="text-[11px] text-[var(--muted-foreground)] leading-snug">{item.desc}</div>
                      </div>
                    </div>
                    {renderSwitch(enabled, () => handleTogglePermission(item.key), `team-perm-${item.key}`)}
                  </div>
                );
              })}
            </div>

            {/* Highlighted Separate Toggle: Owner Financial Privacy */}
            <div className="p-3.5 rounded-xl bg-[var(--primary)]/10 border border-[var(--primary)]/30 flex items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Wallet className="w-4 h-4 text-[var(--primary)] mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--primary)]">
                    {L(
                      'Afficher les finances du propriétaire',
                      'Показывать финансовые показатели владельца',
                      'Ցույց տալ սեփականատիրոջ ֆինանսական ցուցանիշները',
                      'მფლობელის ფინანսური მაჩვენებლების ჩვენება'
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--secondary-foreground)] mt-0.5">
                    {L(
                      "Lorsque désactivé, l'employé ne voit que ses propres dépenses et aucune marge ou prix d'achat.",
                      'Когда выключено, сотрудник видит только свои расходы и не видит цены закупки, общую прибыль и маржу.',
                      'Երբ անջատված է, աշխատակիցը տեսնում է միայն իր ծախսերը և չի տեսնում գնման գները կամ շահույթը։',
                      'გამორთვისას თანამშრომელი ხედავს მხოლოდ საკუთარ ხარჯებს და ვერ ხედავს შესყიდვის ფასებსა და მოგებას.'
                    )}
                  </div>
                </div>
              </div>
              {renderSwitch(
                currentPermissions.canViewOwnerFinances,
                () => handleTogglePermission('canViewOwnerFinances'),
                'team-perm-canViewOwnerFinances',
                true
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
