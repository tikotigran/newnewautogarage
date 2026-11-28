const SESSION_NO_AUTOFILL_NONCE = Math.random().toString(36).slice(2, 8);

export const FORM_NO_AUTOFILL_PROPS = {
  autoComplete: 'off',
} as const;

export const SELECT_NO_AUTOFILL_PROPS = {
  autoComplete: 'off',
  'data-lpignore': 'true',
  'data-form-type': 'other',
} as const;

export type AutofillSuppressionMode = 'standard' | 'sensitive';

export interface NoAutofillInputProps {
  autoComplete: 'off' | 'new-password';
  name: string;
  'data-lpignore': 'true';
  'data-1p-ignore': 'true';
  'data-bwignore': 'true';
  'data-form-type': 'other';
}

function hashFieldKey(key: string): string {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/**
 * Generates non-heuristic attributes for form controls to suppress browser autofill
 * popups (cards MM/YY, addresses, postal codes, cities, full names, phones, IDs).
 *
 * Notice `name` is hashed with a per-session random nonce so Chrome/Edge/Yandex
 * cannot match common semantic keywords (`address`, `zip`, `date`, `name`, `tel`).
 */
export function getNoAutofillProps(
  fieldKey: string,
  mode: AutofillSuppressionMode = 'standard'
): NoAutofillInputProps {
  const safeHash = hashFieldKey(fieldKey.trim() || 'field');
  return {
    autoComplete: mode === 'sensitive' ? 'new-password' : 'off',
    name: `ag_nf_${SESSION_NO_AUTOFILL_NONCE}_${safeHash}`,
    'data-lpignore': 'true',
    'data-1p-ignore': 'true',
    'data-bwignore': 'true',
    'data-form-type': 'other',
  };
}
