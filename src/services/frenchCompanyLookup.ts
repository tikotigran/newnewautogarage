export interface FrenchCompanyLookupData {
  companyName: string;
  siret: string;
  cleanSiret: string;
  siren: string;
  streetNumber: string;
  streetSuffix: string;
  streetType: string;
  streetName: string;
  postalCode: string;
  city: string;
  country: 'France';
  vatNumber: string;
  isClosed: boolean;
  administrativeState: string;
}

export type FrenchCompanyLookupResult =
  | {
      ok: true;
      data: FrenchCompanyLookupData;
      warning?: 'company_closed';
    }
  | {
      ok: false;
      reason: 'invalid_siret' | 'not_found' | 'network_error';
      error: string;
    };

export const FRENCH_COMPANY_STREET_TYPES = [
  'Rue',
  'Avenue',
  'Boulevard',
  'Impasse',
  'Allée',
  'Chemin',
  'Place',
  'Route',
  'Cours',
  'Square',
] as const;

const INSEE_STREET_TYPE_MAP: Record<string, string> = {
  R: 'Rue',
  RUE: 'Rue',
  RLE: 'Rue',
  RUELLE: 'Rue',
  AV: 'Avenue',
  AVE: 'Avenue',
  AVENUE: 'Avenue',
  BD: 'Boulevard',
  BLD: 'Boulevard',
  BLVD: 'Boulevard',
  BOULEVARD: 'Boulevard',
  IMP: 'Impasse',
  IMPASSE: 'Impasse',
  ALL: 'Allée',
  AL: 'Allée',
  ALLEE: 'Allée',
  'ALLÉE': 'Allée',
  CHE: 'Chemin',
  CH: 'Chemin',
  CHEM: 'Chemin',
  CHEMIN: 'Chemin',
  PL: 'Place',
  PLC: 'Place',
  PLACE: 'Place',
  RTE: 'Route',
  ROUTE: 'Route',
  CRS: 'Cours',
  COURS: 'Cours',
  SQ: 'Square',
  SQUARE: 'Square',
};

const INSEE_SUFFIX_MAP: Record<string, string> = {
  B: 'bis',
  BIS: 'bis',
  T: 'ter',
  TER: 'ter',
  Q: 'quater',
  QUATER: 'quater',
  QUI: 'quinquies',
  QUINQUIES: 'quinquies',
  C: 'quater',
};

const FRENCH_LOWERCASE_WORDS = new Set([
  'de',
  'du',
  'des',
  'la',
  'le',
  'les',
  'au',
  'aux',
  'en',
  'et',
  'ou',
  'sur',
  'sous',
  'par',
  'pour',
  'a',
  'à',
]);

const FRENCH_UPPERCASE_ZONE_TOKENS = new Set(['za', 'zi', 'zac', 'zad']);

const FRENCH_APOSTROPHE_PREFIXES = new Set(['d', 'l', 'c', 'j', 'n', 's', 'qu']);

export function cleanSiretInput(rawSiret?: string | null): string {
  return String(rawSiret || '').replace(/[\s.-]+/g, '').trim();
}

export function isValidCleanSiret(cleanSiret: string): boolean {
  return /^\d{14}$/.test(cleanSiret);
}

export function formatSiretDisplay(rawSiret: string): string {
  const clean = cleanSiretInput(rawSiret);
  if (!isValidCleanSiret(clean)) return clean;
  return `${clean.slice(0, 3)} ${clean.slice(3, 6)} ${clean.slice(6, 9)} ${clean.slice(9, 14)}`;
}

/**
 * Computes the official French intra-EU VAT number from a 9-digit SIREN or 14-digit SIRET:
 * key = (12 + 3 * (Number(siren) % 97)) % 97
 * format = FR + 2-digit zero-padded key + 9-digit SIREN
 */
export function computeFrenchVatNumberFromSiret(siretOrSiren?: string | null): string {
  const digits = cleanSiretInput(siretOrSiren);
  if (!/^\d{9,14}$/.test(digits)) return '';
  const siren = digits.slice(0, 9);
  const key = (12 + 3 * (Number(siren) % 97)) % 97;
  return `FR${String(key).padStart(2, '0')}${siren}`;
}

export function normalizeInseeStreetSuffix(rawSuffix?: string | null): string {
  const trimmed = String(rawSuffix || '').trim();
  if (!trimmed) return '';
  const upper = trimmed.toUpperCase();
  if (INSEE_SUFFIX_MAP[upper]) {
    return INSEE_SUFFIX_MAP[upper];
  }
  return trimmed.toLowerCase();
}

export function mapInseeStreetType(rawTypeVoie?: string | null): {
  streetType: string;
  unmappedPrefix: string;
} {
  const trimmed = String(rawTypeVoie || '').trim();
  if (!trimmed) return { streetType: '', unmappedPrefix: '' };

  const normalizedKey = trimmed
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (INSEE_STREET_TYPE_MAP[normalizedKey]) {
    return { streetType: INSEE_STREET_TYPE_MAP[normalizedKey], unmappedPrefix: '' };
  }

  return {
    streetType: '',
    unmappedPrefix: formatFrenchLabel(trimmed, { capitalizeFirstWord: true }),
  };
}

function capitalizeWordToken(token: string): string {
  if (!token) return '';
  const lower = token.toLocaleLowerCase('fr-FR');
  if (FRENCH_UPPERCASE_ZONE_TOKENS.has(lower)) {
    return lower.toUpperCase();
  }
  return token.charAt(0).toLocaleUpperCase('fr-FR') + token.slice(1).toLocaleLowerCase('fr-FR');
}

function formatFrenchLabel(
  raw: string,
  options: { capitalizeFirstWord: boolean }
): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (!cleaned) return '';

  const words = cleaned.split(' ');
  return words
    .map((word, wordIdx) => {
      const hyphenParts = word.split('-');
      return hyphenParts
        .map((part, partIdx) => {
          const isVeryFirst = wordIdx === 0 && partIdx === 0;
          const aposMatch = part.match(/^([A-Za-zÀ-ÖØ-öø-ÿ]{1,2})'(.+)$/);
          if (aposMatch) {
            const prefixLower = aposMatch[1].toLocaleLowerCase('fr-FR');
            const rest = capitalizeWordToken(aposMatch[2]);
            if (FRENCH_APOSTROPHE_PREFIXES.has(prefixLower)) {
              const formattedPrefix =
                isVeryFirst && options.capitalizeFirstWord
                  ? capitalizeWordToken(prefixLower)
                  : prefixLower;
              return `${formattedPrefix}'${rest}`;
            }
          }
          const lower = part.toLocaleLowerCase('fr-FR');
          if (
            FRENCH_LOWERCASE_WORDS.has(lower) &&
            !(isVeryFirst && options.capitalizeFirstWord)
          ) {
            return lower;
          }
          return capitalizeWordToken(lower);
        })
        .join('-');
    })
    .join(' ');
}

export function formatFrenchStreetName(
  rawStreetName?: string | null,
  unmappedTypePrefix?: string
): string {
  const baseFormatted = formatFrenchLabel(String(rawStreetName || ''), {
    capitalizeFirstWord: false,
  });
  const prefix = String(unmappedTypePrefix || '').trim();
  if (prefix && baseFormatted) {
    return `${prefix} ${baseFormatted}`;
  }
  return baseFormatted || prefix;
}

export function formatFrenchCityName(rawCity?: string | null): string {
  return formatFrenchLabel(String(rawCity || ''), {
    capitalizeFirstWord: true,
  });
}

export interface ParsedFrenchAddressLine {
  streetNumber: string;
  streetSuffix: string;
  streetType: string;
  streetName: string;
  postalCode: string;
  city: string;
}

/**
 * Parses a full French address string such as:
 * "15 RUE DE LA MAIRIE 35131 CHARTRES-DE-BRETAGNE"
 * "12B AV DU GENERAL LECLERC 35131 CHARTRES-DE-BRETAGNE"
 * "8 PASSAGE DES ARTISANS 35131 CHARTRES-DE-BRETAGNE"
 */
export function parseFrenchAddressLine(
  rawAddress?: string | null,
  hintCity?: string | null
): ParsedFrenchAddressLine {
  let work = String(rawAddress || '')
    .replace(/\s+/g, ' ')
    .replace(/,\s*france\s*$/i, '')
    .trim();

  if (!work) {
    return {
      streetNumber: '',
      streetSuffix: '',
      streetType: '',
      streetName: '',
      postalCode: '',
      city: '',
    };
  }

  let postalCode = '';
  let city = '';

  const postalMatches = Array.from(work.matchAll(/\b(\d{5})\b/g));
  if (postalMatches.length > 0) {
    const lastMatch = postalMatches[postalMatches.length - 1];
    const matchIndex = lastMatch.index ?? 0;
    postalCode = lastMatch[1];
    const trailingCity = work
      .slice(matchIndex + 5)
      .replace(/^[\s,/-]+/, '')
      .trim();
    if (trailingCity) {
      city = formatFrenchCityName(trailingCity);
    }
    work = work.slice(0, matchIndex).replace(/[\s,]+$/, '').trim();
  } else if (hintCity) {
    const trimmedCity = hintCity.trim();
    if (trimmedCity) {
      const escapedCity = trimmedCity.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const citySuffixRegex = new RegExp(`[\\s,]+${escapedCity}$`, 'i');
      if (citySuffixRegex.test(work)) {
        work = work.replace(citySuffixRegex, '').trim();
      }
    }
  }

  let streetNumber = '';
  let streetSuffix = '';

  const numberMatch = work.match(
    /^(\d+(?:\s*-\s*\d+)?)(?:\s*(bis|ter|quater|quinquies|[abcd])\b)?[\s,]*(.*)$/i
  );
  if (numberMatch) {
    streetNumber = numberMatch[1].replace(/\s+/g, '');
    streetSuffix = numberMatch[2] ? normalizeInseeStreetSuffix(numberMatch[2]) : '';
    work = (numberMatch[3] || '').trim();
  }

  let streetType = '';
  let streetName = '';

  if (work) {
    const tokenMatch = work.match(/^([^\s,]+)[\s,]*(.*)$/);
    if (tokenMatch) {
      const firstToken = tokenMatch[1];
      const restAfterToken = (tokenMatch[2] || '').trim();
      const mapped = mapInseeStreetType(firstToken);
      if (mapped.streetType && restAfterToken) {
        streetType = mapped.streetType;
        streetName = formatFrenchStreetName(restAfterToken);
      } else {
        // Keep the full remaining street part when type_voie isn't in the dropdown
        streetName = formatFrenchLabel(work, { capitalizeFirstWord: true });
      }
    }
  }

  return {
    streetNumber,
    streetSuffix,
    streetType,
    streetName,
    postalCode,
    city,
  };
}

interface RawApiEtablissement {
  siret?: string | null;
  etat_administratif?: string | null;
  numero_voie?: string | null;
  indice_repetition?: string | null;
  type_voie?: string | null;
  libelle_voie?: string | null;
  code_postal?: string | null;
  libelle_commune?: string | null;
  adresse?: string | null;
  geo_adresse?: string | null;
  liste_enseignes?: Array<string | null> | null;
  enseigne_1?: string | null;
  enseigne?: string | null;
  nom_commercial?: string | null;
}

interface RawApiCompanyResult {
  siren?: string | null;
  nom_complet?: string | null;
  nom_raison_sociale?: string | null;
  etat_administratif?: string | null;
  siege?: RawApiEtablissement | null;
  matching_etablissements?: RawApiEtablissement[] | null;
}

interface RawApiSearchResponse {
  results?: RawApiCompanyResult[] | null;
}

function pickFirstNonEmpty(...values: Array<string | null | undefined>): string {
  for (const val of values) {
    const trimmed = String(val || '').trim();
    if (trimmed) return trimmed;
  }
  return '';
}

function resolveCompanyName(
  company: RawApiCompanyResult,
  primaryEtab: RawApiEtablissement | null | undefined,
  fallbackSiege: RawApiEtablissement | null | undefined
): string {
  const baseName = String(company.nom_complet || company.nom_raison_sociale || '').trim();
  const enseigneCandidate =
    (Array.isArray(primaryEtab?.liste_enseignes)
      ? primaryEtab?.liste_enseignes.find((e) => Boolean(e && e.trim()))
      : null) ||
    primaryEtab?.enseigne_1 ||
    primaryEtab?.enseigne ||
    primaryEtab?.nom_commercial ||
    (Array.isArray(fallbackSiege?.liste_enseignes)
      ? fallbackSiege?.liste_enseignes.find((e) => Boolean(e && e.trim()))
      : null) ||
    fallbackSiege?.enseigne_1 ||
    fallbackSiege?.enseigne ||
    fallbackSiege?.nom_commercial ||
    '';
  const enseigne = String(enseigneCandidate || '').trim();

  if (!baseName) return enseigne;
  if (!enseigne) return baseName;
  if (baseName.toLocaleLowerCase('fr-FR').includes(enseigne.toLocaleLowerCase('fr-FR'))) {
    return baseName;
  }
  return `${baseName} (${enseigne})`;
}

export function parseFrenchCompanyApiResponse(
  apiPayload: RawApiSearchResponse | null | undefined,
  rawSiret: string
): FrenchCompanyLookupResult {
  const cleanSiret = cleanSiretInput(rawSiret);
  if (!isValidCleanSiret(cleanSiret)) {
    return {
      ok: false,
      reason: 'invalid_siret',
      error: 'Le SIRET doit contenir exactement 14 chiffres.',
    };
  }

  const results = Array.isArray(apiPayload?.results) ? apiPayload.results : [];
  if (results.length === 0) {
    return {
      ok: false,
      reason: 'not_found',
      error: 'Aucune entreprise trouvée pour ce numéro SIRET.',
    };
  }

  let matchedCompany: RawApiCompanyResult = results[0];
  let matchedEtab: RawApiEtablissement | null = null;

  for (const company of results) {
    const matchingList = Array.isArray(company.matching_etablissements)
      ? company.matching_etablissements
      : [];
    const exact = matchingList.find(
      (etab) => cleanSiretInput(etab?.siret) === cleanSiret
    );
    if (exact) {
      matchedCompany = company;
      matchedEtab = exact;
      break;
    }
  }

  const siege = matchedCompany.siege || null;
  if (!matchedEtab) {
    matchedCompany = results[0];
    matchedEtab = matchedCompany.siege || null;
  }

  // Merge missing fields with `siege` when `siege` represents the same SIRET (or when exact match lacks address data)
  const siegeSiret = cleanSiretInput(siege?.siret);
  const exactHasOwnAddress = Boolean(
    pickFirstNonEmpty(
      matchedEtab?.libelle_voie,
      matchedEtab?.adresse,
      matchedEtab?.geo_adresse
    )
  );
  const canFallbackToSiege =
    Boolean(siege) &&
    (!matchedEtab || !siegeSiret || siegeSiret === cleanSiret || !exactHasOwnAddress);
  const addressFallbackSource = canFallbackToSiege ? siege : null;

  const companyState = String(matchedCompany.etat_administratif || '').trim().toUpperCase();
  const etabState = String(matchedEtab?.etat_administratif || siege?.etat_administratif || '')
    .trim()
    .toUpperCase();
  const isClosed = companyState === 'C' || etabState === 'F';

  const resolvedSiret =
    cleanSiretInput(matchedEtab?.siret) || siegeSiret || cleanSiret;
  const finalCleanSiret = isValidCleanSiret(resolvedSiret) ? resolvedSiret : cleanSiret;
  const siren = finalCleanSiret.slice(0, 9);

  const rawPostalCode = pickFirstNonEmpty(
    matchedEtab?.code_postal,
    addressFallbackSource?.code_postal
  )
    .replace(/\s+/g, '')
    .slice(0, 5);
  const rawCity = pickFirstNonEmpty(
    matchedEtab?.libelle_commune,
    addressFallbackSource?.libelle_commune
  );

  const rawNumeroVoie = pickFirstNonEmpty(
    matchedEtab?.numero_voie,
    addressFallbackSource?.numero_voie
  );
  const rawIndice = pickFirstNonEmpty(
    matchedEtab?.indice_repetition,
    addressFallbackSource?.indice_repetition
  );
  const rawTypeVoie = pickFirstNonEmpty(
    matchedEtab?.type_voie,
    addressFallbackSource?.type_voie
  );
  const rawLibelleVoie = pickFirstNonEmpty(
    matchedEtab?.libelle_voie,
    addressFallbackSource?.libelle_voie
  );

  const rawFullAddress = pickFirstNonEmpty(
    matchedEtab?.adresse,
    matchedEtab?.geo_adresse,
    addressFallbackSource?.adresse,
    addressFallbackSource?.geo_adresse
  );
  const parsedFromAddress = rawFullAddress
    ? parseFrenchAddressLine(rawFullAddress, rawCity)
    : null;

  const streetNumber = rawNumeroVoie || parsedFromAddress?.streetNumber || '';
  const streetSuffix =
    normalizeInseeStreetSuffix(rawIndice) || parsedFromAddress?.streetSuffix || '';

  let streetType = '';
  let streetName = '';
  if (rawLibelleVoie) {
    const mapped = mapInseeStreetType(rawTypeVoie);
    streetType = mapped.streetType || (!rawTypeVoie ? parsedFromAddress?.streetType || '' : '');
    streetName = formatFrenchStreetName(rawLibelleVoie, mapped.unmappedPrefix);
  } else if (parsedFromAddress) {
    if (rawTypeVoie) {
      const mapped = mapInseeStreetType(rawTypeVoie);
      streetType = mapped.streetType || parsedFromAddress.streetType;
      streetName = mapped.unmappedPrefix
        ? formatFrenchStreetName(parsedFromAddress.streetName, mapped.unmappedPrefix)
        : parsedFromAddress.streetName;
    } else {
      streetType = parsedFromAddress.streetType;
      streetName = parsedFromAddress.streetName;
    }
  }

  const postalCode = rawPostalCode || parsedFromAddress?.postalCode || '';
  const city = rawCity
    ? formatFrenchCityName(rawCity)
    : parsedFromAddress?.city || '';

  const data: FrenchCompanyLookupData = {
    companyName: resolveCompanyName(matchedCompany, matchedEtab, addressFallbackSource),
    siret: formatSiretDisplay(finalCleanSiret),
    cleanSiret: finalCleanSiret,
    siren,
    streetNumber,
    streetSuffix,
    streetType,
    streetName,
    postalCode,
    city,
    country: 'France',
    vatNumber: computeFrenchVatNumberFromSiret(finalCleanSiret),
    isClosed,
    administrativeState: companyState || etabState || 'A',
  };

  return isClosed
    ? { ok: true, data, warning: 'company_closed' }
    : { ok: true, data };
}

export async function lookupFrenchCompanyBySiret(
  rawSiret: string,
  options?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<FrenchCompanyLookupResult> {
  const cleanSiret = cleanSiretInput(rawSiret);
  if (!isValidCleanSiret(cleanSiret)) {
    return {
      ok: false,
      reason: 'invalid_siret',
      error: 'Le SIRET doit contenir exactement 14 chiffres.',
    };
  }

  const controller = new AbortController();
  const timeoutMs = options?.timeoutMs ?? 8000;
  let timedOut = false;

  const onExternalAbort = () => controller.abort();
  if (options?.signal) {
    if (options.signal.aborted) {
      return { ok: false, reason: 'network_error', error: 'Recherche annulée.' };
    }
    options.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const timeoutHandle = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  try {
    const response = await fetch(
      `https://recherche-entreprises.api.gouv.fr/search?q=${encodeURIComponent(cleanSiret)}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/json',
        },
        signal: controller.signal,
      }
    );

    if (!response.ok) {
      return {
        ok: false,
        reason: 'network_error',
        error: `Erreur API (${response.status})`,
      };
    }

    const json = (await response.json()) as RawApiSearchResponse;
    return parseFrenchCompanyApiResponse(json, cleanSiret);
  } catch (err) {
    if (options?.signal?.aborted && !timedOut) {
      return {
        ok: false,
        reason: 'network_error',
        error: 'Recherche annulée.',
      };
    }
    return {
      ok: false,
      reason: 'network_error',
      error:
        err instanceof Error && err.message
          ? err.message
          : 'Impossible de contacter le service INSEE.',
    };
  } finally {
    clearTimeout(timeoutHandle);
    if (options?.signal) {
      options.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}
