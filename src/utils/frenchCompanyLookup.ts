import { computeFrenchVatNumberFromSiret } from '../services/frenchCompanyLookup';

export interface FrenchCompanySearchResult {
  siren: string;
  siret: string;
  name: string;
  address: string;
  postalCode: string;
  city: string;
  vatNumber?: string;
  repLastName?: string;
  repFirstName?: string;
  repRole?: string;
}

export function resolveCompanyVatNumber(
  item: Pick<FrenchCompanySearchResult, 'siret' | 'siren' | 'vatNumber'>,
  existingVatNumber?: string | null
): string {
  const computed =
    (item.vatNumber || '').trim() ||
    computeFrenchVatNumberFromSiret(item.siret || item.siren);
  return computed || String(existingVatNumber || '').trim();
}

export function formatSiretDisplay(rawSiret?: string | null): string {
  const digits = (rawSiret || '').replace(/\D/g, '');
  if (digits.length !== 14) {
    return (rawSiret || '').trim();
  }
  return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 9)} ${digits.slice(9, 14)}`;
}

interface RawApiGouvSiege {
  siret?: string;
  numero_voie?: string | null;
  type_voie?: string | null;
  libelle_voie?: string | null;
  complement_adresse?: string | null;
  adresse?: string | null;
  code_postal?: string | null;
  libelle_commune?: string | null;
}

interface RawApiGouvDirigeant {
  nom?: string | null;
  prenoms?: string | null;
  qualite?: string | null;
  type_dirigeant?: string | null;
}

interface RawApiGouvResult {
  siren?: string;
  nom_complet?: string;
  nom_raison_sociale?: string;
  siege?: RawApiGouvSiege;
  dirigeants?: RawApiGouvDirigeant[];
}

function buildStreetAddress(siege?: RawApiGouvSiege): string {
  if (!siege) return '';
  const structured = [
    siege.numero_voie,
    siege.type_voie,
    siege.libelle_voie,
    siege.complement_adresse,
  ]
    .map((p) => (p || '').trim())
    .filter(Boolean)
    .join(' ')
    .trim();
  if (structured) return structured;

  const full = (siege.adresse || '').trim();
  if (!full) return '';
  const cp = (siege.code_postal || '').trim();
  const city = (siege.libelle_commune || '').trim();
  if (cp) {
    const idx = full.lastIndexOf(cp);
    if (idx > 0) {
      return full.slice(0, idx).trim();
    }
  }
  if (city && full.toLowerCase().endsWith(city.toLowerCase())) {
    return full.slice(0, full.length - city.length).trim();
  }
  return full;
}

export function mapFrenchApiCompanyResult(
  raw: RawApiGouvResult | null | undefined
): FrenchCompanySearchResult | null {
  if (!raw) return null;
  const name = (raw.nom_complet || raw.nom_raison_sociale || '').trim();
  const siren = (raw.siren || '').trim();
  const siret = formatSiretDisplay(raw.siege?.siret || '');
  if (!name && !siret) return null;

  const firstPersonDir = Array.isArray(raw.dirigeants)
    ? raw.dirigeants.find((d) => d?.type_dirigeant === 'personne physique' || d?.nom)
    : undefined;

  const vatNumber = computeFrenchVatNumberFromSiret(siret || siren) || undefined;

  return {
    siren,
    siret,
    name: name || `Entreprise ${siret}`,
    address: buildStreetAddress(raw.siege),
    postalCode: (raw.siege?.code_postal || '').trim(),
    city: (raw.siege?.libelle_commune || '').trim(),
    vatNumber,
    repLastName: (firstPersonDir?.nom || '').trim() || undefined,
    repFirstName: (firstPersonDir?.prenoms || '').trim() || undefined,
    repRole: (firstPersonDir?.qualite || '').trim() || undefined,
  };
}

export async function searchFrenchCompanies(
  query: string,
  signal?: AbortSignal
): Promise<FrenchCompanySearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];
  const url = `https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(trimmed)}&per_page=6`;
  const resp = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });
  if (!resp.ok) {
    throw new Error(`API Gouv status ${resp.status}`);
  }
  const data = (await resp.json()) as { results?: RawApiGouvResult[] };
  if (!Array.isArray(data?.results)) return [];
  return data.results
    .map((item) => mapFrenchApiCompanyResult(item))
    .filter((item): item is FrenchCompanySearchResult => Boolean(item));
}

export function isoToFrenchDate(iso?: string | null): string {
  const clean = (iso || '').trim();
  if (!clean) return '';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  const frMatch = /^(\d{2})[./-](\d{2})[./-](\d{4})$/.exec(clean);
  if (frMatch) {
    return `${frMatch[1]}.${frMatch[2]}.${frMatch[3]}`;
  }
  return clean;
}

export function frenchDateToIso(input?: string | null): string | null {
  const clean = (input || '').trim();
  if (!clean) return '';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    ) {
      return clean;
    }
    return null;
  }
  const frMatch = /^(\d{2})[./-](\d{2})[./-](\d{4})$/.exec(clean);
  if (!frMatch) return null;
  const day = Number(frMatch[1]);
  const month = Number(frMatch[2]);
  const year = Number(frMatch[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  if (
    dt.getUTCFullYear() !== year ||
    dt.getUTCMonth() !== month - 1 ||
    dt.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatFrenchDateTyping(raw: string): string {
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  return `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4)}`;
}
