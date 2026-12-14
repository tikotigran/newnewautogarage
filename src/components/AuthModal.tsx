import React, { useEffect, useState } from 'react';
import {
  X,
  Mail,
  Lock,
  LogIn,
  ShieldCheck,
  AlertCircle,
  Loader2,
  UserPlus,
  User as UserIcon,
  Briefcase,
  Sparkles,
  Copy,
  Check,
  ExternalLink,
} from 'lucide-react';
import {
  auth,
  googleProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
} from '../services/firebase';
import firebaseConfig from '../../firebase-applet-config.json';
import { SUPERADMIN_BOOTSTRAP_EMAIL } from '../utils/adminUtils';
import {
  getPendingProfileType,
  getSuperAdminTaxDefaults,
  setPendingProfileType,
} from '../services/adminService';
import { AppUserProfileType, ActiveTeamSession, UserProfile } from '../types/garage';
import {
  authenticateTeamEmployee,
  clearActiveTeamSession,
  resolveEmployeeSessionFromFirebaseUser,
  verifyLocalEmployeeCredentials,
} from '../services/teamService';
import {
  extractErrorCode,
  formatAuthErrorMessage,
  isFirebaseCredentialErrorCode,
  normalizeEmail,
} from '../utils/teamAccess';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { BrandLogo } from './BrandLogo';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDevSuperAdminLogin: (profile: UserProfile) => void;
  onTeamEmployeeLogin?: (session: ActiveTeamSession) => void;
  variant?: 'modal' | 'page';
  initialMode?: 'login' | 'register';
  onEnterDemoMode?: () => void;
  externalError?: string | null;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onDevSuperAdminLogin,
  onTeamEmployeeLogin,
  variant = 'modal',
  initialMode = 'login',
  onEnterDemoMode,
  externalError = null,
}) => {
  const { lang, t } = useI18n();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [selectedProfileType, setSelectedProfileType] = useState<AppUserProfileType>(
    () =>
      getPendingProfileType() ||
      getSuperAdminTaxDefaults().defaultProfileType ||
      'micro_entrepreneur'
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [unauthorizedHost, setUnauthorizedHost] = useState<string | null>(null);
  const [copiedHost, setCopiedHost] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useBodyScrollLock(isOpen && variant !== 'page');

  useEffect(() => {
    setMode(initialMode);
    setError(null);
    setUnauthorizedHost(null);
  }, [initialMode]);

  useEffect(() => {
    if (externalError) {
      setError(externalError);
    }
  }, [externalError]);

  if (!isOpen) return null;

  const isDevEnv =
    import.meta.env.DEV ||
    (typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' ||
        window.location.hostname.includes('run.app')));

  const currentHostname =
    typeof window !== 'undefined' ? window.location.hostname : '';
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`;

  const handleProfileChoice = (next: AppUserProfileType) => {
    setSelectedProfileType(next);
    setPendingProfileType(next);
  };

  const applyAuthError = (err: unknown) => {
    const formatted = formatAuthErrorMessage(err, lang, {
      hostname: currentHostname || 'run.app',
      popupBlockedText: t('authPopupBlocked'),
    });
    if (formatted.isUnauthorizedDomain) {
      setUnauthorizedHost(currentHostname || 'run.app');
    } else {
      setUnauthorizedHost(null);
    }
    setError(formatted.message);
  };

  const handleCopyHostname = async () => {
    if (!unauthorizedHost || typeof navigator === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(unauthorizedHost);
      setCopiedHost(true);
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setUnauthorizedHost(null);
    setIsLoading(true);
    try {
      if (mode === 'register') {
        setPendingProfileType(selectedProfileType);
      }
      const cred = await signInWithPopup(auth, googleProvider);
      try {
        const empSession = await resolveEmployeeSessionFromFirebaseUser({
          uid: cred.user.uid,
          email: cred.user.email || cred.user.providerData?.[0]?.email || null,
        });
        if (empSession) {
          onTeamEmployeeLogin?.(empSession);
        }
      } catch (empErr: unknown) {
        await firebaseSignOut(auth).catch(() => {});
        clearActiveTeamSession();
        applyAuthError(empErr);
        return;
      }
      onClose();
    } catch (err: unknown) {
      applyAuthError(err);
    } finally {
      setIsLoading(false);
    }
  };

  const blockedEmployeeMessage = pickLocalized(lang, {
    fr: "L'accès de cet employé a été bloqué par le propriétaire.",
    ru: 'Доступ сотрудника заблокирован владельцем гаража.',
    hy: 'Աշխատակցի մուտքը արգելափակված է սեփականատիրոջ կողմից։',
    ka: 'თანამშრომლის წვდომა დაბლოკილია მფლობელის მიერ.',
  });

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setUnauthorizedHost(null);
    const cleanEmail = normalizeEmail(email);
    if (!cleanEmail || !password.trim()) {
      setError(t('authMissingFields'));
      return;
    }

    setIsLoading(true);
    try {
      if (mode === 'login') {
        const invalidEmployeePasswordMessage = pickLocalized(lang, {
          fr: 'Mot de passe employé incorrect.',
          ru: 'Неверный пароль сотрудника.',
          hy: 'Աշխատակցի գաղտնաբառը սխալ է։',
          ka: 'თანამშრომლის პაროლი არასწორია.',
        });

        // 1. ALWAYS check employee access (team_access / team_members / local directory by normalized email) FIRST
        const employeeAuth = await authenticateTeamEmployee(cleanEmail, password);
        if (employeeAuth.status === 'ok') {
          if (!auth.currentUser || normalizeEmail(auth.currentUser.email || '') !== cleanEmail) {
            if (auth.currentUser) {
              await firebaseSignOut(auth).catch(() => {});
            }
            await signInWithEmailAndPassword(auth, cleanEmail, password).catch(() => {});
          }
          onTeamEmployeeLogin?.(employeeAuth.session);
          onClose();
          return;
        }
        if (employeeAuth.status === 'blocked') {
          setError(blockedEmployeeMessage);
          return;
        }
        if (employeeAuth.status === 'invalid_password') {
          setError(invalidEmployeePasswordMessage);
          return;
        }

        // 2. Authenticate via Firebase Auth (needed to read team_access when signed out, or for Owner/SuperAdmin)
        try {
          const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);

          // 3. After Firebase Auth succeeds, ALWAYS check team_access by normalized email FIRST
          // so any matching active employee is forced into employee mode even if they also exist in Firebase Auth.
          try {
            const remoteEmployeeSession = await resolveEmployeeSessionFromFirebaseUser({
              uid: cred.user.uid,
              email: cred.user.email || cred.user.providerData?.[0]?.email || cleanEmail,
            });
            if (remoteEmployeeSession) {
              onTeamEmployeeLogin?.(remoteEmployeeSession);
              onClose();
              return;
            }

            const localStatus = await verifyLocalEmployeeCredentials(cleanEmail, password);
            if (localStatus === 'blocked') {
              await firebaseSignOut(auth).catch(() => {});
              clearActiveTeamSession();
              setError(blockedEmployeeMessage);
              return;
            }
            if (localStatus === 'invalid_password') {
              await firebaseSignOut(auth).catch(() => {});
              clearActiveTeamSession();
              setError(invalidEmployeePasswordMessage);
              return;
            }
          } catch (empErr: unknown) {
            await firebaseSignOut(auth).catch(() => {});
            clearActiveTeamSession();
            applyAuthError(empErr);
            return;
          }

          onClose();
          return;
        } catch (authErr: unknown) {
          if (employeeAuth.status === 'permission_denied') {
            const authCode = extractErrorCode(authErr);
            if (isFirebaseCredentialErrorCode(authCode)) {
              setError(
                pickLocalized(lang, {
                  fr: 'E-mail ou mot de passe incorrect. Vérification team_access refusée par Firestore (permission-denied).',
                  ru: 'Неверный email или пароль. Проверка аккаунта сотрудника в team_access отклонена Firestore (permission-denied).',
                  hy: 'Սխալ էլ. փոստ կամ գաղտնաբառ։ team_access ստուգումը մերժվել է Firestore-ի կողմից (permission-denied)։',
                  ka: 'არასწორი ელფოსტა ან პაროლი. team_access შემოწმება უარყოფილია Firestore-ის მიერ (permission-denied).',
                })
              );
            } else {
              applyAuthError({ code: 'permission-denied', message: employeeAuth.errorMessage });
            }
            return;
          }
          if (employeeAuth.status === 'error') {
            applyAuthError(new Error(employeeAuth.errorMessage));
            return;
          }

          // Neither Owner Firebase Auth nor Employee team_access matched
          applyAuthError(authErr);
          return;
        }
      } else {
        setPendingProfileType(selectedProfileType);
        await createUserWithEmailAndPassword(auth, cleanEmail, password);
        onClose();
      }
    } catch (err: unknown) {
      applyAuthError(err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDevBypass = () => {
    const now = new Date().toISOString();
    const adminProfile: UserProfile = {
      uid: 'dev_superadmin_hq',
      email: SUPERADMIN_BOOTSTRAP_EMAIL,
      displayName: 'Direction AutoGarage',
      garageName: 'AutoGarage Manager HQ',
      role: 'superadmin',
      profileType: 'micro_entrepreneur',
      planId: 'enterprise',
      vehicleLimit: 9999,
      activeVehiclesCount: 0,
      subscriptionStatus: 'active',
      mrrAmount: 79,
      createdAt: now,
      updatedAt: now,
    };
    onDevSuperAdminLogin(adminProfile);
    onClose();
  };

  const isFullPage = variant === 'page';

  const cardContent = (
    <div className="w-full max-w-md bg-[var(--card)] border border-[var(--border)] rounded-2xl shadow-2xl overflow-hidden">
      {/* Header */}
      {isFullPage ? (
        <div className="px-6 pt-6 pb-4 border-b border-[var(--border)] text-center space-y-2.5">
          <BrandLogo
            alt={t('appName')}
            size="lg"
            testId="auth-page-brand-logo"
            className="mx-auto border-[var(--border)] shadow-lg"
          />
          <div>
            <div className="text-lg font-extrabold tracking-tight text-[var(--foreground)]">
              {t('appName')}
            </div>
            <h1 id="auth-modal-title" className="text-sm font-bold text-[var(--secondary-foreground)] mt-1">
              {mode === 'login' ? t('authSignInTitle') : t('authRegisterTitle')}
            </h1>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5">{t('authSubtitle')}</p>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5">
            <BrandLogo
              alt={t('appName')}
              size="sm"
              testId="auth-modal-brand-logo"
              className="border-[var(--border)]"
            />
            <div>
              <h2 id="auth-modal-title" className="text-base font-bold text-[var(--foreground)]">
                {mode === 'login' ? t('authSignInTitle') : t('authRegisterTitle')}
              </h2>
              <p className="text-[11px] text-[var(--muted-foreground)]">{t('authSubtitle')}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={t('closeBtn')}
            className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

        {/* Body */}
        <div className="p-5 space-y-3.5">
          {error && (
            <div
              data-testid={unauthorizedHost ? 'auth-unauthorized-domain-banner' : 'auth-error-banner'}
              className="p-3 rounded-xl bg-[var(--ag-expense-color)]/10 border border-[var(--ag-expense-color)]/30 text-[var(--ag-expense-color)] text-xs space-y-2"
            >
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[var(--ag-expense-color)]" />
                <span className="font-semibold">{error}</span>
              </div>

              {unauthorizedHost && (
                <div className="pl-6 space-y-2 text-[11px] text-[var(--secondary-foreground)]">
                  <p>
                    {pickLocalized(lang, {
                      fr: 'Ajoutez ce domaine dans Firebase Console → Authentication → Settings → Authorized domains, ou utilisez la connexion par e-mail / le mode démo ci-dessous :',
                      ru: 'Добавьте этот домен в Firebase Console → Authentication → Settings → Authorized domains, либо войдите по Email/паролю или через Демо-режим ниже:',
                      hy: 'Ավելացրեք այս դոմենը Firebase Console → Authentication → Settings → Authorized domains բաժնում կամ մուտք գործեք Email-ով / դեմո ռեժիմով։',
                      ka: 'დაამატეთ ეს დոմენი Firebase Console → Authentication → Settings → Authorized domains-ში, ან შედით Email-ით / დემო რეჟიმით:',
                    })}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <code className="flex-1 px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)] font-mono text-[10px] text-[var(--primary)] truncate">
                      {unauthorizedHost}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyHostname}
                      className="px-2 py-1 rounded-lg bg-[var(--surface-muted)] hover:opacity-90 text-[var(--foreground)] border border-[var(--border)] inline-flex items-center gap-1 shrink-0"
                    >
                      {copiedHost ? <Check className="w-3 h-3 text-[var(--success)]" /> : <Copy className="w-3 h-3" />}
                    </button>
                    <a
                      href={firebaseAuthSettingsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2 py-1 rounded-lg bg-[var(--primary)]/15 hover:bg-[var(--primary)]/25 text-[var(--primary)] border border-[var(--primary)]/30 inline-flex items-center gap-1 shrink-0"
                    >
                      <span>Firebase</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Two-Profile Type Picker during Registration */}
          {mode === 'register' && (
            <div data-testid="auth-profile-picker" className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--secondary-foreground)]">
                {t('profileSwitchLabel')}
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="auth-profile-particulier"
                  onClick={() => handleProfileChoice('particulier')}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    selectedProfileType === 'particulier'
                      ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--foreground)]'
                      : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <UserIcon className="w-3.5 h-3.5 text-[var(--ag-info-color)] shrink-0" />
                    <span className="truncate">{t('profileParticulierTitle')}</span>
                  </div>
                  <p className="text-[10px] text-[var(--muted-foreground)] mt-1 line-clamp-2">
                    {t('profileParticulierDesc')}
                  </p>
                </button>

                <button
                  type="button"
                  data-testid="auth-profile-micro"
                  onClick={() => handleProfileChoice('micro_entrepreneur')}
                  className={`p-2.5 rounded-xl border text-left transition ${
                    selectedProfileType === 'micro_entrepreneur'
                      ? 'bg-[var(--primary)]/15 border-[var(--primary)] text-[var(--foreground)]'
                      : 'bg-[var(--background)] border-[var(--border)] text-[var(--secondary-foreground)] hover:border-[var(--primary)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Briefcase className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                    <span className="truncate">{t('profileMicroTitle')}</span>
                  </div>
                  <p className="text-[10px] text-[var(--muted-foreground)] mt-1 line-clamp-2">
                    {t('profileMicroDesc')}
                  </p>
                </button>
              </div>
            </div>
          )}

          {/* Google Sign In */}
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={isLoading}
            className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:bg-[var(--background)] text-[var(--foreground)] border border-[var(--border)] transition disabled:opacity-60"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
              />
            </svg>
            <span>{t('authGoogle')}</span>
          </button>

          <div className="relative flex items-center">
            <div className="flex-grow border-t border-[var(--border)]" />
            <span className="px-3 text-[11px] text-[var(--muted-foreground)]">{t('authOrEmail')}</span>
            <div className="flex-grow border-t border-[var(--border)]" />
          </div>

          {/* Email & Password Form */}
          <form onSubmit={handleEmailSubmit} autoComplete="off" className="space-y-3">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
              >
                {t('email')}
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="off"
                  data-lpignore="true"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@garage.fr"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-[var(--secondary-foreground)] mb-1"
              >
                {t('authPassword')}
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  data-lpignore="true"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] transition disabled:opacity-60"
            >
              {isLoading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === 'login' ? (
                <LogIn className="w-4 h-4" />
              ) : (
                <UserPlus className="w-4 h-4" />
              )}
              <span>
                {mode === 'login' ? t('authSubmitLogin') : t('authSubmitRegister')}
              </span>
            </button>
          </form>

          <div className="text-center">
            <button
              type="button"
              data-testid="auth-mode-toggle"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError(null);
              }}
              className="text-xs text-[var(--muted-foreground)] hover:text-[var(--primary)] transition"
            >
              {mode === 'login' ? t('authNoAccount') : t('authHaveAccount')}
            </button>
          </div>

          {isFullPage && onEnterDemoMode && (
            <div className="pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                data-testid="auth-enter-demo-btn"
                onClick={onEnterDemoMode}
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[var(--primary)]/10 hover:bg-[var(--primary)]/20 text-[var(--primary)] border border-[var(--primary)]/30 transition disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4 text-[var(--primary)]" />
                <span>
                  {pickLocalized(lang, {
                    fr: 'Découvrir le mode démo',
                    ru: 'Попробовать демо-режим',
                    hy: 'Փորձել դեմո ռեժիմը',
                    ka: 'სცადეთ დემო რეჟიმი',
                  })}
                </span>
              </button>
            </div>
          )}

          {/* Dev / Preview SuperAdmin Fallback (modal only) */}
          {!isFullPage && isDevEnv && (
            <div className="pt-3 border-t border-[var(--border)]">
              <button
                type="button"
                onClick={handleDevBypass}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-[var(--surface-muted)] hover:opacity-90 text-[var(--primary)] border border-[var(--primary)]/30 transition"
              >
                <ShieldCheck className="w-4 h-4" />
                <span>
                  {t('authDevAdmin', { email: SUPERADMIN_BOOTSTRAP_EMAIL })}
                </span>
              </button>
            </div>
          )}
        </div>
      </div>
  );

  if (isFullPage) {
    return (
      <div
        data-testid="full-screen-auth"
        className="min-h-screen flex items-center justify-center bg-[var(--background)] text-[var(--foreground)] p-4"
      >
        {cardContent}
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {cardContent}
    </div>
  );
};

