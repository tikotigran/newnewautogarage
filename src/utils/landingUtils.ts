import { UserProfile } from '../types/garage';
import { isSuperAdminUser } from './adminUtils';

export type LandingLegalModalKind = 'mentions' | 'cgu' | 'rgpd' | 'contact';

export function isLandingUrl(pathname?: string, search?: string): boolean {
  const resolvedPath =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '');
  const resolvedSearch =
    search ?? (typeof window !== 'undefined' ? window.location.search : '');

  const normalizedPath = resolvedPath.replace(/\/+$/, '') || '/';
  if (normalizedPath === '/landing' || normalizedPath === '/presentation') {
    return true;
  }

  const params = new URLSearchParams(resolvedSearch);
  return params.get('view') === 'landing' || params.get('mode') === 'landing';
}

export function canAccessAdminLandingLink(params: {
  email?: string | null;
  emailVerified?: boolean;
  profile?: Pick<UserProfile, 'role'> | null;
}): boolean {
  return isSuperAdminUser(params);
}

export interface LandingContactInput {
  fullName: string;
  email: string;
  company?: string;
  preferredEdition: 'cloud' | 'local_pc' | 'both';
  message: string;
}

export interface LandingContactValidationResult {
  valid: boolean;
  error?: string;
  normalized?: LandingContactInput;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateLandingContactInput(
  input: LandingContactInput
): LandingContactValidationResult {
  const fullName = input.fullName.trim();
  const email = input.email.trim();
  const company = (input.company || '').trim();
  const message = input.message.trim();

  if (fullName.length < 2) {
    return {
      valid: false,
      error: 'Veuillez indiquer votre nom complet ou celui de votre structure.',
    };
  }

  if (!EMAIL_PATTERN.test(email)) {
    return {
      valid: false,
      error: 'Veuillez saisir une adresse e-mail professionnelle valide.',
    };
  }

  if (message.length < 8) {
    return {
      valid: false,
      error: 'Veuillez préciser brièvement votre besoin (minimum 8 caractères).',
    };
  }

  return {
    valid: true,
    normalized: {
      fullName: fullName.slice(0, 120),
      email: email.toLowerCase(),
      company: company.slice(0, 120),
      preferredEdition: input.preferredEdition,
      message: message.slice(0, 1500),
    },
  };
}
