import {
  BillingDocument,
  BuyerInfo,
  Client,
  ClientType,
  PurchasePaymentMethod,
  SupplierCivility,
  SupplierIdentityDocType,
  Vehicle,
} from '../types/garage';
import type { CreateClientInput } from '../services/garageService';
import { matchCanonicalStreetType, normalizeSplitAddressParts } from './cerfa15776';
import { frenchDateToIso } from './frenchCompanyLookup';
import { DEFAULT_GARAGE_ID } from './garageUtils';
import { Language, pickLocalized } from './i18nUtils';

export function filterClientsByGarage(
  clients: readonly Client[],
  activeGarageId: string | null
): Client[] {
  if (!activeGarageId) return [...clients];
  return clients.filter((c) =>
    c.garageId ? c.garageId === activeGarageId : activeGarageId === DEFAULT_GARAGE_ID
  );
}

export function getClientTypeLabel(type: ClientType, lang: Language): string {
  if (type === 'company') {
    return pickLocalized(lang, {
      fr: 'Entreprise (Pro)',
      ru: 'Компания (Pro)',
      hy: 'Ընկերություն (Pro)',
      ka: 'კომპანია (Pro)',
    });
  }
  return pickLocalized(lang, {
    fr: 'Particulier',
    ru: 'Частное лицо',
    hy: 'Անհատ',
    ka: 'ფიზიკური პირი',
  });
}

export function getClientTypeBadgeShort(type: ClientType, lang: Language): string {
  if (type === 'company') {
    return pickLocalized(lang, {
      fr: 'Professionnel',
      ru: 'Компания',
      hy: 'Ընկերություն',
      ka: 'კომპანია',
    });
  }
  return pickLocalized(lang, {
    fr: 'Particulier',
    ru: 'Част. лицо',
    hy: 'Անհատ',
    ka: 'ფიზ. პირი',
  });
}

export function formatClientDisplayName(
  client: Pick<Client, 'type' | 'name' | 'companyName' | 'civility' | 'lastName' | 'firstName'>,
  includeCivility = false
): string {
  if (client.type === 'company') {
    return (client.companyName || client.name || '').trim();
  }
  const last = (client.lastName || '').trim();
  const first = (client.firstName || '').trim();
  const baseName = [last ? last.toUpperCase() : '', first].filter(Boolean).join(' ').trim();
  const resolved = baseName || (client.name || '').trim();
  if (includeCivility && client.civility) {
    const civ = client.civility === 'M' ? 'M.' : client.civility === 'Mme' ? 'Mme' : '';
    return [civ, resolved].filter(Boolean).join(' ').trim();
  }
  return resolved;
}

export function formatClientFullAddress(
  client?: Pick<Client, 'address' | 'postalCode' | 'city' | 'country' | 'streetNumber' | 'streetExtension' | 'streetType' | 'streetName'> | null
): string {
  if (!client) return '';
  const splitStreet = [
    client.streetNumber?.trim(),
    client.streetExtension?.trim(),
    client.streetType?.trim(),
    client.streetName?.trim(),
  ]
    .filter(Boolean)
    .join(' ');
  const street = (client.address || '').trim() || splitStreet;
  const locality = [client.postalCode?.trim(), client.city?.trim()].filter(Boolean).join(' ');
  const parts = [street, locality, client.country?.trim()].filter(Boolean);
  return parts.join(', ');
}

export function getClientInitials(
  client: Pick<Client, 'name' | 'companyName' | 'firstName' | 'lastName'>
): string {
  const fn = (client.firstName || '').trim();
  const ln = (client.lastName || '').trim();
  if (fn && ln) {
    return `${fn[0]}${ln[0]}`.toUpperCase();
  }
  const cleanName = (client.companyName || client.name || '').trim();
  if (!cleanName) return 'CL';
  const words = cleanName.split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  return cleanName.slice(0, 2).toUpperCase();
}

export function validateClientInput(input: {
  type: ClientType;
  name: string;
  firstName?: string;
  lastName?: string;
  companyName?: string;
  email?: string;
  birthDateRaw?: string;
  identityDocIssueDateRaw?: string;
}): string[] {
  const errors: string[] = [];

  if (input.type === 'individual') {
    if (!input.lastName?.trim() && !input.name.trim()) {
      errors.push('lastname_required');
    }
    if (!input.firstName?.trim() && !input.name.trim()) {
      errors.push('firstname_required');
    }
  } else {
    if (!(input.companyName?.trim() || input.name.trim())) {
      errors.push('company_name_required');
    }
  }

  const trimmedName = (input.companyName || input.name || '').trim();
  if (!trimmedName) {
    errors.push('name_required');
  } else if (trimmedName.length > 140) {
    errors.push('name_too_long');
  }

  if (input.email && input.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.email.trim())) {
    errors.push('invalid_email');
  }

  if (input.birthDateRaw && input.birthDateRaw.trim()) {
    if (frenchDateToIso(input.birthDateRaw) === null) {
      errors.push('invalid_birth_date');
    }
  }

  if (input.identityDocIssueDateRaw && input.identityDocIssueDateRaw.trim()) {
    if (frenchDateToIso(input.identityDocIssueDateRaw) === null) {
      errors.push('invalid_issue_date');
    }
  }

  return errors;
}

function normalizeMatchText(val?: string | null): string {
  return (val || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function normalizeClientSiret(siret?: string | null): string {
  if (!siret || typeof siret !== 'string') return '';
  return siret.replace(/\D+/g, '');
}

export function findDuplicateClientBySiret(
  siret: string | null | undefined,
  clients: readonly Client[],
  excludeClientId?: string | null
): Client | null {
  const normalizedTarget = normalizeClientSiret(siret);
  if (!normalizedTarget) return null;

  for (const candidate of clients) {
    if (excludeClientId && candidate.id === excludeClientId) {
      continue;
    }
    if (normalizeClientSiret(candidate.siret) === normalizedTarget) {
      return candidate;
    }
  }
  return null;
}

export function formatDuplicateClientSiretWarning(
  existingClient: Pick<
    Client,
    'type' | 'name' | 'companyName' | 'civility' | 'lastName' | 'firstName' | 'siret'
  >,
  lang: Language = 'ru'
): { title: string; message: string; clientName: string } {
  const clientName = formatClientDisplayName(existingClient) || existingClient.name || '—';
  const title = pickLocalized(lang, {
    fr: 'Un client avec ce SIRET existe déjà',
    ru: 'Клиент с таким SIRET уже существует',
    hy: 'Այս SIRET-ով հաճախորդ արդեն գոյություն ունի',
    ka: 'ამ SIRET-ით კლიენტი უკვე არსებობს',
  });
  const message = pickLocalized(lang, {
    fr: `Le client « ${clientName} » avec ce numéro SIRET existe déjà dans la base. L’enregistrement en double est bloqué.`,
    ru: `Клиент «${clientName}» с таким номером SIRET уже есть в базе. Повторное сохранение заблокировано.`,
    hy: `«${clientName}» հաճախորդը արդեն գրանցված է այս SIRET համարով։ Կրկնակի պահպանումը արգելափակված է։`,
    ka: `კლიენტი «${clientName}» ამ SIRET ნომრით უკვე არის ბაზაში. განმეორებითი შენახვა დაბლოკილია.`,
  });
  return { title, message, clientName };
}

export interface ClientPurchasedVehiclesStats {
  vehicles: Vehicle[];
  count: number;
  totalSpent: number;
  lastSaleDate: string | null;
}

export function getClientPurchasedVehicles(
  client: Pick<Client, 'id' | 'type' | 'name' | 'companyName' | 'firstName' | 'lastName'>,
  vehicles: readonly Vehicle[]
): ClientPurchasedVehiclesStats {
  const nameCandidates = new Set<string>();
  const addCandidate = (s?: string) => {
    const n = normalizeMatchText(s);
    if (n) nameCandidates.add(n);
  };
  addCandidate(client.name);
  addCandidate(client.companyName);
  if (client.firstName || client.lastName) {
    addCandidate(`${client.lastName || ''} ${client.firstName || ''}`);
    addCandidate(`${client.firstName || ''} ${client.lastName || ''}`);
  }

  const matched = vehicles.filter((v) => {
    const linkedClientId = v.clientId || v.buyerInfo?.clientId;
    if (linkedClientId) {
      return linkedClientId === client.id;
    }
    if (v.status === 'sold' && v.buyerInfo?.fullName) {
      return nameCandidates.has(normalizeMatchText(v.buyerInfo.fullName));
    }
    return false;
  });

  matched.sort((a, b) => {
    const dateA = a.buyerInfo?.saleDate || a.updatedAt || '';
    const dateB = b.buyerInfo?.saleDate || b.updatedAt || '';
    return dateB.localeCompare(dateA);
  });

  const totalSpent = matched.reduce((sum, v) => {
    const price = Number(v.buyerInfo?.salePrice);
    return sum + (Number.isFinite(price) && price > 0 ? price : 0);
  }, 0);

  return {
    vehicles: matched,
    count: matched.length,
    totalSpent: Math.round((totalSpent + Number.EPSILON) * 100) / 100,
    lastSaleDate: matched[0]?.buyerInfo?.saleDate || null,
  };
}

export function getClientBillingDocuments(
  client: Pick<Client, 'id' | 'type' | 'name' | 'companyName' | 'firstName' | 'lastName'>,
  billingDocuments: readonly BillingDocument[]
): BillingDocument[] {
  const nameCandidates = new Set<string>();
  const addCandidate = (s?: string) => {
    const n = normalizeMatchText(s);
    if (n) nameCandidates.add(n);
  };
  addCandidate(client.name);
  addCandidate(client.companyName);
  if (client.firstName || client.lastName) {
    addCandidate(`${client.lastName || ''} ${client.firstName || ''}`);
    addCandidate(`${client.firstName || ''} ${client.lastName || ''}`);
  }

  const matched = billingDocuments.filter((doc) => {
    if (doc.clientId) {
      return doc.clientId === client.id;
    }
    const candidateNames = [
      doc.clientCompanyName,
      doc.clientName,
      doc.clientLastName || doc.clientFirstName
        ? `${doc.clientLastName || ''} ${doc.clientFirstName || ''}`
        : '',
    ];
    return candidateNames.some((n) => {
      const normalized = normalizeMatchText(n);
      return Boolean(normalized && nameCandidates.has(normalized));
    });
  });

  return [...matched].sort((a, b) => {
    const dateA = a.issueDate || a.createdAt || '';
    const dateB = b.issueDate || b.createdAt || '';
    return dateB.localeCompare(dateA);
  });
}

export function hasClientIdentityDetails(client: Client): boolean {
  if (client.type === 'company') {
    return Boolean(
      client.repLastName?.trim() ||
        client.repFirstName?.trim() ||
        client.repRole?.trim() ||
        client.contactPerson?.trim() ||
        client.siret?.trim() ||
        client.vatNumber?.trim()
    );
  }
  return Boolean(
    client.civility ||
      client.lastName?.trim() ||
      client.firstName?.trim() ||
      client.birthDate?.trim() ||
      client.birthPlace?.trim() ||
      client.identityDocType?.trim() ||
      client.identityDocNumber?.trim() ||
      client.identityDocIssueDate?.trim() ||
      client.identityDocIssuer?.trim()
  );
}

export function filterClients(
  clients: readonly Client[],
  options: {
    searchQuery: string;
    typeFilter: 'all' | ClientType;
  }
): Client[] {
  const q = options.searchQuery.trim().toLowerCase();
  return clients.filter((c) => {
    if (options.typeFilter !== 'all' && c.type !== options.typeFilter) {
      return false;
    }
    if (!q) return true;
    const haystack = [
      c.name,
      c.companyName,
      c.firstName,
      c.lastName,
      c.siret,
      c.vatNumber,
      c.phone,
      c.email,
      c.city,
      c.postalCode,
      c.address,
      c.contactPerson,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export interface MappedClientBuyerFields {
  clientId: string;
  isCompany: boolean;
  sex: 'M' | 'F' | '';
  fullName: string;
  siret: string;
  birthDate: string;
  birthPlace: string;
  streetNumber: string;
  streetExtension: string;
  streetType: string;
  streetName: string;
  postalCode: string;
  city: string;
  phone: string;
  email: string;
  identityDocType: SupplierIdentityDocType | string;
  identityDocNumber: string;
  identityDocIssueDate: string;
  identityDocIssuer: string;
}

export function mapClientToBuyerFields(client: Client): MappedClientBuyerFields {
  const split = normalizeSplitAddressParts({
    streetNumber: client.streetNumber,
    streetExtension: client.streetExtension,
    streetType: client.streetType,
    streetName: client.streetName,
    rawAddress: client.address,
  });

  const isCompany = client.type === 'company';
  const sex: 'M' | 'F' | '' = isCompany
    ? ''
    : client.civility === 'Mme'
    ? 'F'
    : client.civility === 'M'
    ? 'M'
    : '';

  return {
    clientId: client.id,
    isCompany,
    sex,
    fullName: formatClientDisplayName(client),
    siret: isCompany ? (client.siret || '').trim() : '',
    birthDate: isCompany ? '' : (client.birthDate || '').trim(),
    birthPlace: isCompany ? '' : (client.birthPlace || '').trim(),
    streetNumber: split.streetNumber,
    streetExtension: split.streetExtension,
    streetType: matchCanonicalStreetType(split.streetType),
    streetName: split.streetName,
    postalCode: (client.postalCode || '').trim(),
    city: (client.city || '').trim(),
    phone: (client.phone || '').trim(),
    email: (client.email || '').trim(),
    identityDocType: client.identityDocType || '',
    identityDocNumber: (client.identityDocNumber || '').trim(),
    identityDocIssueDate: (client.identityDocIssueDate || '').trim(),
    identityDocIssuer: (client.identityDocIssuer || '').trim(),
  };
}

export function buildClientPayloadFromBuyer(params: {
  userId: string;
  garageId?: string;
  isCompany: boolean;
  sex?: 'M' | 'F' | '';
  fullName: string;
  siret?: string;
  birthDate?: string;
  birthPlace?: string;
  streetNumber?: string;
  streetExtension?: string;
  streetType?: string;
  streetName?: string;
  postalCode?: string;
  city?: string;
  phone?: string;
  email?: string;
  identityDocType?: SupplierIdentityDocType | string;
  identityDocNumber?: string;
  identityDocIssueDate?: string;
  identityDocIssuer?: string;
  paymentMethod?: PurchasePaymentMethod | '';
}): CreateClientInput {
  const trimmedName = params.fullName.trim();
  const streetAddress = [
    params.streetNumber?.trim(),
    params.streetExtension?.trim(),
    params.streetType?.trim(),
    params.streetName?.trim(),
  ]
    .filter(Boolean)
    .join(' ');

  if (params.isCompany) {
    return {
      userId: params.userId,
      garageId: params.garageId || DEFAULT_GARAGE_ID,
      type: 'company',
      name: trimmedName,
      companyName: trimmedName,
      siret: params.siret?.trim() || undefined,
      phone: params.phone?.trim() || undefined,
      email: params.email?.trim() || undefined,
      address: streetAddress || undefined,
      postalCode: params.postalCode?.trim() || undefined,
      city: params.city?.trim() || undefined,
      country: 'France',
      streetNumber: params.streetNumber?.trim() || undefined,
      streetExtension: params.streetExtension?.trim() || undefined,
      streetType: params.streetType?.trim() || undefined,
      streetName: params.streetName?.trim() || undefined,
      identityDocType: params.identityDocType?.trim() || undefined,
      identityDocNumber: params.identityDocNumber?.trim() || undefined,
      identityDocIssueDate: params.identityDocIssueDate?.trim() || undefined,
      identityDocIssuer: params.identityDocIssuer?.trim() || undefined,
    };
  }

  const tokens = trimmedName.split(/\s+/).filter(Boolean);
  const lastName = tokens.length > 1 ? tokens[0] : trimmedName;
  const firstName = tokens.length > 1 ? tokens.slice(1).join(' ') : '';
  const civility: SupplierCivility | undefined =
    params.sex === 'F' ? 'Mme' : params.sex === 'M' ? 'M' : undefined;

  return {
    userId: params.userId,
    garageId: params.garageId || DEFAULT_GARAGE_ID,
    type: 'individual',
    name: trimmedName,
    civility,
    lastName,
    firstName: firstName || undefined,
    birthDate: params.birthDate?.trim() || undefined,
    birthPlace: params.birthPlace?.trim() || undefined,
    phone: params.phone?.trim() || undefined,
    email: params.email?.trim() || undefined,
    address: streetAddress || undefined,
    postalCode: params.postalCode?.trim() || undefined,
    city: params.city?.trim() || undefined,
    country: 'France',
    streetNumber: params.streetNumber?.trim() || undefined,
    streetExtension: params.streetExtension?.trim() || undefined,
    streetType: params.streetType?.trim() || undefined,
    streetName: params.streetName?.trim() || undefined,
    identityDocType: params.identityDocType?.trim() || undefined,
    identityDocNumber: params.identityDocNumber?.trim() || undefined,
    identityDocIssueDate: params.identityDocIssueDate?.trim() || undefined,
    identityDocIssuer: params.identityDocIssuer?.trim() || undefined,
  };
}

export function resolveClientForBuyerInfo(
  vehicle: Pick<Vehicle, 'clientId' | 'buyerInfo'>,
  clients: readonly Client[]
): Client | null {
  const targetId = vehicle.clientId || vehicle.buyerInfo?.clientId;
  if (!targetId) return null;
  return clients.find((c) => c.id === targetId) || null;
}

export function formatBuyerIdentitySummaryFromBuyerOrClient(
  buyer?: Partial<BuyerInfo> | null,
  client?: Client | null
): {
  docType?: string;
  docNumber?: string;
  docIssueDate?: string;
  docIssuer?: string;
} {
  return {
    docType: buyer?.identityDocType?.trim() || client?.identityDocType?.trim() || '',
    docNumber: buyer?.identityDocNumber?.trim() || client?.identityDocNumber?.trim() || '',
    docIssueDate: buyer?.identityDocIssueDate?.trim() || client?.identityDocIssueDate?.trim() || '',
    docIssuer: buyer?.identityDocIssuer?.trim() || client?.identityDocIssuer?.trim() || '',
  };
}

export function sanitizePhoneForTel(phone?: string | null): string {
  if (!phone || typeof phone !== 'string') return '';
  const trimmed = phone.trim();
  if (!trimmed) return '';
  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D+/g, '');
  if (!digits) return '';
  return hasLeadingPlus ? `+${digits}` : digits;
}

export function buildClientGoogleMapsUrl(
  client?: Pick<
    Client,
    | 'address'
    | 'postalCode'
    | 'city'
    | 'country'
    | 'streetNumber'
    | 'streetExtension'
    | 'streetType'
    | 'streetName'
  > | null
): string {
  if (!client) return '';
  const hasLocationDetails = Boolean(
    client.address?.trim() ||
      client.streetName?.trim() ||
      client.postalCode?.trim() ||
      client.city?.trim()
  );
  if (!hasLocationDetails) return '';
  const query = formatClientFullAddress(client);
  if (!query) return '';
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

