import jsPDF from 'jspdf';
import {
  GarageSettings,
  GarageWorkspace,
  StatusProfileData,
  Vehicle,
  WarrantyCoveredComponentId,
  WarrantyDurationMonths,
  WarrantyRecord,
} from '../types/garage';
import { DEFAULT_GARAGE_ID } from './garageUtils';
import { DEFAULT_GARAGE_SETTINGS } from '../services/garageService';

export interface WarrantyComponentOption {
  id: WarrantyCoveredComponentId;
  labelFr: string;
  labelRu: string;
  labelHy: string;
  labelKa: string;
  defaultSelected: boolean;
}

export const WARRANTY_COVERED_COMPONENTS: WarrantyComponentOption[] = [
  {
    id: 'moteur',
    labelFr: 'Moteur',
    labelRu: 'Двигатель (Moteur)',
    labelHy: 'Շարժիչ (Moteur)',
    labelKa: 'ძრავი (Moteur)',
    defaultSelected: true,
  },
  {
    id: 'boite_vitesses',
    labelFr: 'Boîte de vitesses',
    labelRu: 'Коробка передач (Boîte de vitesses)',
    labelHy: 'Փոխանցման տուփ (Boîte de vitesses)',
    labelKa: 'გადაცემათა კოლოფი (Boîte de vitesses)',
    defaultSelected: true,
  },
  {
    id: 'turbo',
    labelFr: 'Turbo / Suralimentation',
    labelRu: 'Турбина (Turbo)',
    labelHy: 'Տուրբին (Turbo)',
    labelKa: 'ტურბინა (Turbo)',
    defaultSelected: true,
  },
  {
    id: 'transmission_pont',
    labelFr: 'Pont / Transmission',
    labelRu: 'Трансмиссия / Мост',
    labelHy: 'Տրանսմիսիա / Կամուրջ',
    labelKa: 'ტრანსმისია / ხიდი',
    defaultSelected: true,
  },
  {
    id: 'injection',
    labelFr: 'Injection / Alimentation',
    labelRu: 'Топливная система / Инжектор',
    labelHy: 'Վառելիքի ներարկում',
    labelKa: 'ინჟექტორი / საწვავის სისტემა',
    defaultSelected: false,
  },
  {
    id: 'refroidissement',
    labelFr: 'Système de refroidissement',
    labelRu: 'Система охлаждения',
    labelHy: 'Սառեցման համակարգ',
    labelKa: 'გაგრილების სისტემა',
    defaultSelected: false,
  },
  {
    id: 'alternateur_demarreur',
    labelFr: 'Alternateur / Démarreur',
    labelRu: 'Генератор / Стартер',
    labelHy: 'Գեներատոր / Մեկնարկիչ',
    labelKa: 'გენერატორი / სტარტერი',
    defaultSelected: false,
  },
  {
    id: 'direction',
    labelFr: 'Direction',
    labelRu: 'Рулевое управление',
    labelHy: 'Ղեկային համակարգ',
    labelKa: 'საჭის მექანიზმი',
    defaultSelected: false,
  },
  {
    id: 'freinage_abs',
    labelFr: 'Freinage / ABS',
    labelRu: 'Тормозная система / ABS',
    labelHy: 'Արգելակման համակարգ / ABS',
    labelKa: 'სამუხრუჭე სისტემა / ABS',
    defaultSelected: false,
  },
  {
    id: 'climatisation',
    labelFr: 'Climatisation',
    labelRu: 'Кондиционер / Климат',
    labelHy: 'Օդորակիչ',
    labelKa: 'კონდიციონერი',
    defaultSelected: false,
  },
  {
    id: 'electronique',
    labelFr: 'Électronique / Calculateurs',
    labelRu: 'Электроника / ЭБУ',
    labelHy: 'Էլեկտրոնիկա / ԷԿՈՒ',
    labelKa: 'ელექტრონიკა / მართვის ბლოკები',
    defaultSelected: false,
  },
];

export const WARRANTY_DURATION_OPTIONS: WarrantyDurationMonths[] = [3, 6, 12];

export const DEFAULT_WARRANTY_CONDITIONS_FR = `1. OBJET : La présente garantie commerciale couvre exclusivement les organes sélectionnés ci-dessus en cas de panne mécanique, électrique ou électronique fortuite survenant pendant la période et dans la limite de kilométrage indiquées.
2. ENTRETIEN OBLIGATOIRE : L'acheteur s'engage à effectuer les entretiens périodiques (vidanges, filtres, courroies, liquides) conformément aux préconisations du constructeur et à en conserver les factures justificatives.
3. EXCLUSIONS : Sont exclus de la garantie les pièces d'usure normale (plaquettes et disques de frein, embrayage, pneumatiques, batterie 12V, balais d'essuie-glace, ampoules, courroies, bougies, filtres, fluides), la carrosserie, les vitrages, la sellerie, ainsi que toute panne résultant d'une négligence, d'un accident, d'une surchauffe prolongée, d'un usage sportif ou d'une modification non autorisée.
4. PRISE EN CHARGE : En cas d'incident couvert, l'acheteur doit impérativement contacter le garage vendeur avant tout démontage ou réparation par un tiers. Aucune facture engagée sans accord écrit préalable ne sera remboursée.`;

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatWarrantyFrDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
  if (!match) return dateStr;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function computeWarrantyEndDate(startDate: string, durationMonths: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec((startDate || '').trim());
  if (!match) return '';
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const safeMonths = Math.max(0, Math.round(Number(durationMonths) || 0));

  const targetMonthTotal = monthIndex + safeMonths;
  const targetYear = year + Math.floor(targetMonthTotal / 12);
  const targetMonth = ((targetMonthTotal % 12) + 12) % 12;

  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
  const clampedDay = Math.min(day, daysInTargetMonth);

  return `${targetYear}-${String(targetMonth + 1).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}`;
}

export function sanitizeWarrantyDocNumber(raw: string): string {
  return (raw || '').replace(/\D+/g, '').slice(0, 40);
}

export function generateNextWarrantyNumber(
  existingWarranties: Pick<WarrantyRecord, 'docNumber'>[],
  refDate?: string
): string {
  const yearMatch = /^(\d{4})/.exec((refDate || '').trim());
  const year = yearMatch ? yearMatch[1] : String(new Date().getFullYear());
  let maxSeq = 0;

  for (const item of existingWarranties) {
    const clean = sanitizeWarrantyDocNumber(item.docNumber || '');
    if (!clean) continue;
    if (clean.startsWith(year) && clean.length > 4) {
      const seq = Number(clean.slice(4));
      if (Number.isFinite(seq) && seq > maxSeq) {
        maxSeq = seq;
      }
    }
  }

  return `${year}${String(maxSeq + 1).padStart(4, '0')}`;
}

export function getWarrantyComponentLabel(
  idOrLabel: string,
  lang: 'fr' | 'ru' | 'hy' | 'ka' | string = 'fr'
): string {
  const found = WARRANTY_COVERED_COMPONENTS.find((c) => c.id === idOrLabel);
  if (!found) return idOrLabel;
  if (lang === 'ru') return found.labelRu;
  if (lang === 'hy') return found.labelHy;
  if (lang === 'ka') return found.labelKa;
  return found.labelFr;
}

export function getWarrantyComponentDocLabel(idOrLabel: string): string {
  const found = WARRANTY_COVERED_COMPONENTS.find((c) => c.id === idOrLabel);
  return found ? found.labelFr : idOrLabel;
}

export function filterWarrantiesByGarage(
  warranties: WarrantyRecord[],
  activeGarageId: string | null | undefined,
  defaultGarageId: string = DEFAULT_GARAGE_ID
): WarrantyRecord[] {
  if (!activeGarageId) return warranties;
  return warranties.filter((w) =>
    w.garageId ? w.garageId === activeGarageId : activeGarageId === defaultGarageId
  );
}

export interface WarrantySellerDetails {
  garageId?: string;
  profileId?: string;
  name: string;
  street: string;
  cityLine: string;
  phone: string;
  email: string;
  siret: string;
  vat: string;
  logoDataUrl?: string;
  signatureDataUrl?: string;
}

export interface WarrantySellerResolveOptions {
  activeGarageId?: string | null;
  garageId?: string | null;
  sellerProfileId?: string | null;
  vehicle?: Pick<Vehicle, 'garageId' | 'sellerProfileId' | 'buyerInfo'> | null;
  garages?: GarageWorkspace[];
  settingsByGarageId?: Record<string, GarageSettings>;
}

function firstNonEmpty(...values: Array<string | undefined | null>): string {
  for (const val of values) {
    if (typeof val === 'string') {
      const trimmed = val.trim();
      if (trimmed.length > 0) return trimmed;
    }
  }
  return '';
}

function buildStreetFromParts(
  source?: Partial<StatusProfileData> | Partial<GarageSettings> | null
): string {
  if (!source) return '';
  return [
    source.streetNumber,
    source.streetExtension,
    source.streetType,
    source.streetName,
  ]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean)
    .join(' ');
}

function getWarrantyBusinessPoolForGarage(
  garageId: string,
  fallbackSettings: GarageSettings | undefined,
  options?: WarrantySellerResolveOptions
) {
  const gs = options?.settingsByGarageId?.[garageId];
  const ws = options?.garages?.find((g) => g.id === garageId);
  if (gs?.businessProfiles && gs.businessProfiles.length > 0) {
    return gs.businessProfiles;
  }
  if (
    fallbackSettings &&
    (fallbackSettings.garageId === garageId ||
      (!fallbackSettings.garageId && (options?.garages?.length || 0) <= 1) ||
      (options?.garages?.length || 0) <= 1) &&
    fallbackSettings.businessProfiles &&
    fallbackSettings.businessProfiles.length > 0
  ) {
    return fallbackSettings.businessProfiles;
  }
  if (ws?.businessProfiles && ws.businessProfiles.length > 0) {
    return ws.businessProfiles;
  }
  return [];
}

function resolveWarrantySettingsForGarage(
  targetGarageId: string,
  fallbackSettings: GarageSettings | undefined,
  options?: WarrantySellerResolveOptions
): GarageSettings | undefined {
  if (targetGarageId && options?.settingsByGarageId?.[targetGarageId]) {
    return options.settingsByGarageId[targetGarageId];
  }
  if (
    targetGarageId &&
    fallbackSettings?.garageId &&
    fallbackSettings.garageId === targetGarageId
  ) {
    return fallbackSettings;
  }
  const hasDedicatedGarageContext = Boolean(
    targetGarageId && options?.garages?.some((g) => g.id === targetGarageId)
  );
  if (hasDedicatedGarageContext) {
    return undefined;
  }
  return fallbackSettings;
}

export function resolveWarrantySellerDetails(
  garageSettings: GarageSettings = DEFAULT_GARAGE_SETTINGS,
  options?: WarrantySellerResolveOptions
): WarrantySellerDetails {
  let targetGarageId = firstNonEmpty(
    options?.garageId,
    options?.vehicle?.garageId,
    options?.activeGarageId,
    garageSettings?.garageId,
    options?.garages?.[0]?.id,
    DEFAULT_GARAGE_ID
  );

  const candidateProfileId = firstNonEmpty(
    options?.sellerProfileId,
    options?.vehicle?.sellerProfileId,
    options?.vehicle?.buyerInfo?.sellerProfileId
  );

  let businessPool = getWarrantyBusinessPoolForGarage(targetGarageId, garageSettings, options);
  let selectedProfile = candidateProfileId
    ? businessPool.find((p) => p.id === candidateProfileId)
    : undefined;

  // If the vehicle references a business profile that belongs to another garage workspace, switch to that garage.
  if (candidateProfileId && !selectedProfile && options?.garages?.length) {
    for (const g of options.garages) {
      if (!g?.id || g.id === targetGarageId) continue;
      const otherPool = getWarrantyBusinessPoolForGarage(g.id, garageSettings, options);
      const found = otherPool.find((p) => p.id === candidateProfileId);
      if (found) {
        targetGarageId = g.id;
        businessPool = otherPool;
        selectedProfile = found;
        break;
      }
    }
  }

  if (!selectedProfile) {
    selectedProfile = businessPool.find((p) => p.isDefault) || businessPool[0];
  }

  const matchedSettings = resolveWarrantySettingsForGarage(
    targetGarageId,
    garageSettings,
    options
  );
  const matchedWorkspace = targetGarageId
    ? options?.garages?.find((g) => g.id === targetGarageId)
    : undefined;

  // Avoid bleeding primary flat GarageSettings fields into a distinct secondary business profile.
  const isolateSecondaryProfile = Boolean(
    selectedProfile &&
      !selectedProfile.isDefault &&
      businessPool.length > 1 &&
      firstNonEmpty(selectedProfile.name, selectedProfile.siret)
  );

  const proFallback = isolateSecondaryProfile
    ? undefined
    : matchedSettings?.proProfile || matchedWorkspace?.proProfile;
  const pub = isolateSecondaryProfile ? undefined : matchedSettings?.publicShowroom;

  const name = firstNonEmpty(
    selectedProfile?.name,
    proFallback?.name,
    isolateSecondaryProfile ? undefined : matchedSettings?.name,
    isolateSecondaryProfile ? undefined : matchedWorkspace?.name,
    pub?.title
  );

  const street = firstNonEmpty(
    buildStreetFromParts(selectedProfile),
    buildStreetFromParts(proFallback),
    isolateSecondaryProfile ? undefined : buildStreetFromParts(matchedSettings),
    pub?.streetAddress
  );

  const postalCode = firstNonEmpty(
    selectedProfile?.postalCode,
    proFallback?.postalCode,
    isolateSecondaryProfile ? undefined : matchedSettings?.postalCode,
    pub?.postalCode
  );

  const city = firstNonEmpty(
    selectedProfile?.city,
    proFallback?.city,
    isolateSecondaryProfile ? undefined : matchedSettings?.city,
    isolateSecondaryProfile ? undefined : matchedWorkspace?.city,
    pub?.city
  );

  return {
    garageId: targetGarageId || undefined,
    profileId: selectedProfile?.id || undefined,
    name,
    street,
    cityLine: [postalCode, city].filter(Boolean).join(' ').trim(),
    phone: firstNonEmpty(
      selectedProfile?.phone,
      proFallback?.phone,
      isolateSecondaryProfile ? undefined : matchedSettings?.phone,
      pub?.phone
    ),
    email: firstNonEmpty(
      selectedProfile?.email,
      proFallback?.email,
      isolateSecondaryProfile ? undefined : matchedSettings?.email,
      pub?.email
    ),
    siret: firstNonEmpty(
      selectedProfile?.siret,
      proFallback?.siret,
      isolateSecondaryProfile ? undefined : matchedSettings?.siret,
      isolateSecondaryProfile ? undefined : matchedWorkspace?.siret,
      pub?.siret
    ),
    vat: firstNonEmpty(
      selectedProfile?.vatNumber,
      proFallback?.vatNumber,
      isolateSecondaryProfile ? undefined : matchedSettings?.vatNumber
    ),
    logoDataUrl: firstNonEmpty(matchedSettings?.logoDataUrl) || undefined,
    signatureDataUrl: firstNonEmpty(matchedSettings?.signatureDataUrl) || undefined,
  };
}

export function extractBuyerDetailsFromVehicle(vehicle: Vehicle): {
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerEmail: string;
} {
  const buyer = vehicle.buyerInfo;
  if (!buyer) {
    return { buyerName: '', buyerPhone: '', buyerAddress: '', buyerEmail: '' };
  }

  const buyerName = (buyer.fullName || '').trim();

  const streetPart =
    (buyer.address || '').trim() ||
    [buyer.streetNumber, buyer.streetExtension, buyer.streetType, buyer.streetName]
      .filter(Boolean)
      .join(' ')
      .trim();

  const cityPart = [buyer.postalCode, buyer.city].filter(Boolean).join(' ').trim();
  const buyerAddress =
    streetPart && cityPart && !streetPart.toLowerCase().includes(cityPart.toLowerCase())
      ? `${streetPart}, ${cityPart}`
      : streetPart || cityPart;

  return {
    buyerName,
    buyerPhone: (buyer.phone || '').trim(),
    buyerAddress,
    buyerEmail: (buyer.email || '').trim(),
  };
}

export interface WarrantyFormDraft {
  id?: string;
  sourceMode: 'from_vehicle' | 'manual';
  docNumber: string;
  vehicleId: string;
  vehiclePlate: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleMileage: string;
  vehicleVin: string;
  buyerName: string;
  buyerPhone: string;
  buyerAddress: string;
  buyerEmail: string;
  startDate: string;
  durationMonths: number;
  endDate: string;
  mileageLimitKm: string;
  coveredComponents: string[];
  conditionsText: string;
}

export function createEmptyWarrantyDraft(
  existingWarranties: Pick<WarrantyRecord, 'docNumber'>[],
  sourceMode: 'from_vehicle' | 'manual' = 'from_vehicle'
): WarrantyFormDraft {
  const startDate = getTodayIsoDate();
  const durationMonths = 6;
  return {
    sourceMode,
    docNumber: generateNextWarrantyNumber(existingWarranties, startDate),
    vehicleId: '',
    vehiclePlate: '',
    vehicleMake: '',
    vehicleModel: '',
    vehicleMileage: '',
    vehicleVin: '',
    buyerName: '',
    buyerPhone: '',
    buyerAddress: '',
    buyerEmail: '',
    startDate,
    durationMonths,
    endDate: computeWarrantyEndDate(startDate, durationMonths),
    mileageLimitKm: '10000',
    coveredComponents: WARRANTY_COVERED_COMPONENTS.filter((c) => c.defaultSelected).map((c) => c.id),
    conditionsText: DEFAULT_WARRANTY_CONDITIONS_FR,
  };
}

export function buildWarrantyDraftFromVehicle(
  vehicle: Vehicle,
  existingWarranties: Pick<WarrantyRecord, 'docNumber'>[],
  baseDraft?: Partial<WarrantyFormDraft>
): WarrantyFormDraft {
  const validSaleDate =
    vehicle.buyerInfo?.saleDate && /^\d{4}-\d{2}-\d{2}$/.test(vehicle.buyerInfo.saleDate.trim())
      ? vehicle.buyerInfo.saleDate.trim()
      : '';
  const startDate = baseDraft?.startDate || validSaleDate || getTodayIsoDate();
  const durationMonths = baseDraft?.durationMonths || 6;
  const buyer = extractBuyerDetailsFromVehicle(vehicle);

  return {
    id: baseDraft?.id,
    sourceMode: 'from_vehicle',
    docNumber: baseDraft?.docNumber || generateNextWarrantyNumber(existingWarranties, startDate),
    vehicleId: vehicle.id,
    vehiclePlate: (vehicle.registrationNumber || '').trim(),
    vehicleMake: (vehicle.make || '').trim(),
    vehicleModel: (vehicle.model || '').trim(),
    vehicleMileage:
      vehicle.mileage !== undefined && vehicle.mileage !== null && vehicle.mileage >= 0
        ? String(vehicle.mileage)
        : '',
    vehicleVin: (vehicle.vin || '').trim(),
    buyerName: buyer.buyerName,
    buyerPhone: buyer.buyerPhone,
    buyerAddress: buyer.buyerAddress,
    buyerEmail: buyer.buyerEmail,
    startDate,
    durationMonths,
    endDate: computeWarrantyEndDate(startDate, durationMonths),
    mileageLimitKm: baseDraft?.mileageLimitKm || '10000',
    coveredComponents:
      baseDraft?.coveredComponents && baseDraft.coveredComponents.length > 0
        ? baseDraft.coveredComponents
        : WARRANTY_COVERED_COMPONENTS.filter((c) => c.defaultSelected).map((c) => c.id),
    conditionsText:
      baseDraft?.conditionsText !== undefined
        ? baseDraft.conditionsText
        : DEFAULT_WARRANTY_CONDITIONS_FR,
  };
}

export function warrantyRecordToDraft(record: WarrantyRecord): WarrantyFormDraft {
  return {
    id: record.id,
    sourceMode: record.sourceMode,
    docNumber: record.docNumber,
    vehicleId: record.vehicleId || '',
    vehiclePlate: record.vehiclePlate || '',
    vehicleMake: record.vehicleMake || '',
    vehicleModel: record.vehicleModel || '',
    vehicleMileage:
      record.vehicleMileage !== undefined && record.vehicleMileage !== null
        ? String(record.vehicleMileage)
        : '',
    vehicleVin: record.vehicleVin || '',
    buyerName: record.buyerName || '',
    buyerPhone: record.buyerPhone || '',
    buyerAddress: record.buyerAddress || '',
    buyerEmail: record.buyerEmail || '',
    startDate: record.startDate || getTodayIsoDate(),
    durationMonths: record.durationMonths || 6,
    endDate: record.endDate || computeWarrantyEndDate(record.startDate, record.durationMonths || 6),
    mileageLimitKm: String(record.mileageLimitKm ?? 10000),
    coveredComponents: Array.isArray(record.coveredComponents) ? record.coveredComponents : [],
    conditionsText: record.conditionsText ?? DEFAULT_WARRANTY_CONDITIONS_FR,
  };
}

function escapeHtml(text: string): string {
  return (text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface WarrantyPrintableInput {
  docNumber: string;
  vehiclePlate?: string;
  vehicleMake: string;
  vehicleModel: string;
  vehicleMileage?: number | string;
  vehicleVin?: string;
  buyerName: string;
  buyerPhone?: string;
  buyerAddress?: string;
  buyerEmail?: string;
  startDate: string;
  durationMonths: number;
  endDate: string;
  mileageLimitKm: number | string;
  coveredComponents: string[];
  conditionsText?: string;
}

export function buildWarrantyPrintHtml(
  warranty: WarrantyPrintableInput,
  garageSettings: GarageSettings = DEFAULT_GARAGE_SETTINGS,
  options: { autoPrint?: boolean; sellerDetails?: WarrantySellerDetails } = {}
): string {
  const seller = options.sellerDetails || resolveWarrantySellerDetails(garageSettings);
  const displayNum = sanitizeWarrantyDocNumber(warranty.docNumber) || warranty.docNumber || '—';
  const hasMileage =
    warranty.vehicleMileage !== undefined &&
    warranty.vehicleMileage !== null &&
    String(warranty.vehicleMileage).trim() !== '' &&
    Number.isFinite(Number(warranty.vehicleMileage));
  const mileageDisplay = hasMileage
    ? `${Number(warranty.vehicleMileage).toLocaleString('fr-FR')} km`
    : '—';
  const limitDisplay =
    Number(warranty.mileageLimitKm) > 0
      ? `${Number(warranty.mileageLimitKm).toLocaleString('fr-FR')} km`
      : 'Kilométrage illimité';

  const logoHtml = seller.logoDataUrl
    ? `<img src="${seller.logoDataUrl}" alt="${escapeHtml(seller.name)}" style="height:64px;width:auto;max-width:260px;object-fit:contain;" />`
    : seller.name
      ? `<div style="display:inline-flex;align-items:center;justify-content:center;padding:6px 12px;border-radius:4px;background:#0f172a;color:#ffffff;font-weight:900;font-size:14px;text-transform:uppercase;letter-spacing:-0.02em;">${escapeHtml(
          seller.name.slice(0, 2).toUpperCase()
        )}</div>`
      : '';

  const componentsHtml =
    warranty.coveredComponents && warranty.coveredComponents.length > 0
      ? warranty.coveredComponents
          .map(
            (c) =>
              `<span style="display:inline-block;padding:4px 10px;border:1px solid #cbd5e1;border-radius:4px;background:#f8fafc;color:#0f172a;font-size:11px;font-weight:700;margin:0 6px 6px 0;">✓ ${escapeHtml(
                getWarrantyComponentDocLabel(c)
              )}</span>`
          )
          .join('')
      : `<span style="color:#64748b;font-style:italic;font-size:11px;">Aucun organe sélectionné</span>`;

  const signatureImgHtml = seller.signatureDataUrl
    ? `<img src="${seller.signatureDataUrl}" alt="Signature" style="height:56px;width:auto;max-width:180px;object-fit:contain;margin-top:6px;" />`
    : `<div style="height:56px;"></div>`;

  const autoPrintScript = options.autoPrint
    ? `<script>window.addEventListener('load',function(){setTimeout(function(){try{window.focus();window.print();}catch(e){}},220);});</script>`
    : '';

  return `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Garantie N° ${escapeHtml(displayNum)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px;
      background: #f1f5f9;
      color: #0f172a;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, Arial, sans-serif;
      font-size: 12px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .sheet {
      width: 100%;
      max-width: 794px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 32px 36px;
    }
    .spec-row {
      display: flex;
      justify-content: space-between;
      gap: 12px;
      padding: 4px 0;
      border-bottom: 1px solid #f1f5f9;
    }
    .spec-row:last-child { border-bottom: none; }
    @media print {
      body { background: #ffffff !important; padding: 0 !important; }
      .sheet { border: none !important; border-radius: 0 !important; padding: 0 !important; max-width: none !important; }
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:24px;padding-bottom:18px;border-bottom:2px solid #0f172a;">
      <div>
        ${logoHtml}
        <div style="margin-top:8px;">
          <div style="font-size:15px;font-weight:800;text-transform:uppercase;color:#0f172a;">${escapeHtml(
            seller.name
          )}</div>
          ${seller.street ? `<div style="font-size:11px;color:#475569;">${escapeHtml(seller.street)}</div>` : ''}
          ${seller.cityLine ? `<div style="font-size:11px;color:#475569;">${escapeHtml(seller.cityLine)}</div>` : ''}
          ${seller.phone ? `<div style="font-size:11px;color:#475569;">Tél : ${escapeHtml(seller.phone)}</div>` : ''}
          ${seller.email ? `<div style="font-size:11px;color:#475569;">${escapeHtml(seller.email)}</div>` : ''}
          ${
            seller.siret
              ? `<div style="font-size:11px;color:#475569;">SIRET : ${escapeHtml(seller.siret)}${
                  seller.vat ? ` · TVA : ${escapeHtml(seller.vat)}` : ''
                }</div>`
              : ''
          }
        </div>
      </div>
      <div style="text-align:right;flex-shrink:0;">
        <div style="font-size:18px;font-weight:900;text-transform:uppercase;letter-spacing:0.02em;color:#1d4ed8;">CERTIFICAT DE GARANTIE</div>
        <div style="font-size:14px;font-weight:800;margin-top:4px;color:#0f172a;">N° <span style="font-family:monospace;">${escapeHtml(
          displayNum
        )}</span></div>
        <div style="font-size:11px;color:#475569;margin-top:4px;">Établi le ${escapeHtml(
          formatWarrantyFrDate(warranty.startDate)
        )}</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:20px;padding:18px 0;border-bottom:1px solid #e2e8f0;">
      <div style="border:1px solid #e2e8f0;border-radius:6px;padding:12px 14px;background:#f8fafc;">
        <div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin-bottom:6px;">ACHETEUR / BÉNÉFICIAIRE</div>
        <div style="font-size:13px;font-weight:800;color:#0f172a;text-transform:uppercase;">${escapeHtml(
          warranty.buyerName || '—'
        )}</div>
        ${warranty.buyerAddress ? `<div style="font-size:11px;color:#334155;margin-top:3px;">${escapeHtml(warranty.buyerAddress)}</div>` : ''}
        ${warranty.buyerPhone ? `<div style="font-size:11px;color:#334155;margin-top:2px;">Tél : ${escapeHtml(warranty.buyerPhone)}</div>` : ''}
        ${warranty.buyerEmail ? `<div style="font-size:11px;color:#334155;margin-top:2px;">Email : ${escapeHtml(warranty.buyerEmail)}</div>` : ''}
      </div>

      <div style="border:1px solid #e2e8f0;border-radius:6px;padding:12px 14px;background:#f8fafc;">
        <div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin-bottom:6px;">VÉHICULE COUVERT</div>
        <div class="spec-row"><span style="color:#64748b;">Immatriculation :</span><strong style="font-family:monospace;">${escapeHtml(
          warranty.vehiclePlate || '—'
        )}</strong></div>
        <div class="spec-row"><span style="color:#64748b;">Marque :</span><strong>${escapeHtml(
          warranty.vehicleMake || '—'
        )}</strong></div>
        <div class="spec-row"><span style="color:#64748b;">Modèle :</span><strong>${escapeHtml(
          warranty.vehicleModel || '—'
        )}</strong></div>
        <div class="spec-row"><span style="color:#64748b;">Kilométrage :</span><strong>${escapeHtml(
          mileageDisplay
        )}</strong></div>
        <div class="spec-row"><span style="color:#64748b;">VIN :</span><strong style="font-family:monospace;">${escapeHtml(
          warranty.vehicleVin || '—'
        )}</strong></div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;padding:14px 0;border-bottom:1px solid #e2e8f0;">
      <div style="padding:8px 10px;border:1px solid #e2e8f0;border-radius:4px;">
        <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:#64748b;">DATE DE DÉBUT</div>
        <div style="font-size:12px;font-weight:700;margin-top:2px;">${escapeHtml(
          formatWarrantyFrDate(warranty.startDate)
        )}</div>
      </div>
      <div style="padding:8px 10px;border:1px solid #e2e8f0;border-radius:4px;">
        <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:#64748b;">DURÉE</div>
        <div style="font-size:12px;font-weight:700;margin-top:2px;">${escapeHtml(
          String(warranty.durationMonths || 0)
        )} mois</div>
      </div>
      <div style="padding:8px 10px;border:1px solid #e2e8f0;border-radius:4px;">
        <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:#64748b;">DATE DE FIN</div>
        <div style="font-size:12px;font-weight:700;margin-top:2px;">${escapeHtml(
          formatWarrantyFrDate(warranty.endDate)
        )}</div>
      </div>
      <div style="padding:8px 10px;border:1px solid #e2e8f0;border-radius:4px;">
        <div style="font-size:9px;font-weight:800;text-transform:uppercase;color:#64748b;">PLAFOND KILOMÉTRIQUE</div>
        <div style="font-size:12px;font-weight:700;margin-top:2px;">${escapeHtml(limitDisplay)}</div>
      </div>
    </div>

    <div style="padding:14px 0;border-bottom:1px solid #e2e8f0;">
      <div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin-bottom:8px;">ORGANES COUVERTS PAR LA GARANTIE</div>
      <div>${componentsHtml}</div>
    </div>

    <div style="padding:14px 0;border-bottom:1px solid #e2e8f0;">
      <div style="font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:0.06em;color:#64748b;margin-bottom:6px;">CONDITIONS ET EXCLUSIONS</div>
      <div style="font-size:10.5px;color:#334155;white-space:pre-wrap;line-height:1.5;">${escapeHtml(
        warranty.conditionsText || ''
      )}</div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;padding-top:18px;">
      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:12px 14px;min-height:110px;">
        <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#475569;">CACHET ET SIGNATURE DU VENDEUR</div>
        <div style="font-size:10px;color:#64748b;margin-top:2px;">${escapeHtml(seller.name)}</div>
        ${signatureImgHtml}
      </div>
      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:12px 14px;min-height:110px;">
        <div style="font-size:10px;font-weight:800;text-transform:uppercase;color:#475569;">SIGNATURE DE L'ACHETEUR</div>
        <div style="font-size:10px;color:#64748b;margin-top:2px;">Précédée de la mention « Lu et approuvé »</div>
      </div>
    </div>

    <div style="margin-top:18px;padding-top:10px;border-top:1px solid #e2e8f0;text-align:center;font-size:10px;color:#64748b;">
      ${escapeHtml(
        [
          seller.name,
          seller.siret ? `SIRET ${seller.siret}` : '',
          seller.vat ? `TVA ${seller.vat}` : '',
          `Garantie N° ${displayNum}`,
        ]
          .filter(Boolean)
          .join(' — ')
      )}
    </div>
  </div>
  ${autoPrintScript}
</body>
</html>`;
}

function pdfSafeText(text: string): string {
  // jsPDF built-in Helvetica supports Latin-1 (WinAnsi), strip characters outside Latin-1 range
  return (text || '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2713/g, '[x]')
    .replace(/[^\x09\x0A\x0D\x20-\xFF]/g, ' ');
}

export function generateWarrantyPDF(
  warranty: WarrantyPrintableInput,
  garageSettings: GarageSettings = DEFAULT_GARAGE_SETTINGS,
  options: { sellerDetails?: WarrantySellerDetails } = {}
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const seller = options.sellerDetails || resolveWarrantySellerDetails(garageSettings);
  const displayNum = sanitizeWarrantyDocNumber(warranty.docNumber) || warranty.docNumber || '0001';
  const margin = 14;
  const pageWidth = 210;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Header left (logo + company info)
  let headerTextX = margin;
  let logoBottomY = y;
  if (seller.logoDataUrl) {
    try {
      const kind = seller.logoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      const props = doc.getImageProperties(seller.logoDataUrl);
      const scale = Math.min(46 / Math.max(1, props.width), 17.5 / Math.max(1, props.height));
      const w = props.width * scale;
      const h = props.height * scale;
      doc.addImage(seller.logoDataUrl, kind, margin, y, w, h);
      headerTextX = margin + w + 4;
      logoBottomY = y + h;
    } catch {
      headerTextX = margin;
      logoBottomY = y;
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafeText(seller.name.toUpperCase()), headerTextX, y + 4);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  let sellerY = y + 9;
  const sellerLines = [
    seller.street,
    seller.cityLine,
    seller.phone ? `Tel : ${seller.phone}` : '',
    seller.email,
    seller.siret ? `SIRET : ${seller.siret}${seller.vat ? ` - TVA : ${seller.vat}` : ''}` : '',
  ].filter(Boolean);
  for (const line of sellerLines) {
    doc.text(pdfSafeText(line), headerTextX, sellerY);
    sellerY += 4;
  }

  // Header right (Document title + number)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(29, 78, 216);
  doc.text('CERTIFICAT DE GARANTIE', pageWidth - margin, y + 5, { align: 'right' });

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafeText(`N° ${displayNum}`), pageWidth - margin, y + 11, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(
    pdfSafeText(`Etabli le ${formatWarrantyFrDate(warranty.startDate)}`),
    pageWidth - margin,
    y + 16,
    { align: 'right' }
  );

  y = Math.max(sellerY + 2, logoBottomY + 3, y + 26);
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Buyer + Vehicle two-column cards
  const colGap = 6;
  const colW = (contentWidth - colGap) / 2;
  const cardTop = y;
  const cardH = 44;

  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(margin, cardTop, colW, cardH, 2, 2, 'FD');
  doc.roundedRect(margin + colW + colGap, cardTop, colW, cardH, 2, 2, 'FD');

  // Left card: Buyer
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('ACHETEUR / BENEFICIAIRE', margin + 4, cardTop + 5.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(pdfSafeText((warranty.buyerName || '—').toUpperCase()), margin + 4, cardTop + 11.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  let by = cardTop + 17;
  if (warranty.buyerAddress) {
    const wrappedAddr = doc.splitTextToSize(pdfSafeText(warranty.buyerAddress), colW - 8) as string[];
    for (const line of wrappedAddr.slice(0, 2)) {
      doc.text(line, margin + 4, by);
      by += 4.2;
    }
  }
  if (warranty.buyerPhone) {
    doc.text(pdfSafeText(`Tel : ${warranty.buyerPhone}`), margin + 4, by);
    by += 4.2;
  }
  if (warranty.buyerEmail) {
    doc.text(pdfSafeText(`Email : ${warranty.buyerEmail}`), margin + 4, by);
  }

  // Right card: Vehicle (each spec on its own line)
  const vx = margin + colW + colGap + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text('VEHICULE COUVERT', vx, cardTop + 5.5);

  const specs: [string, string][] = [
    ['Immatriculation :', warranty.vehiclePlate || '—'],
    ['Marque :', warranty.vehicleMake || '—'],
    ['Modèle :', warranty.vehicleModel || '—'],
    [
      'Kilométrage :',
      warranty.vehicleMileage !== undefined &&
      warranty.vehicleMileage !== null &&
      String(warranty.vehicleMileage).trim() !== '' &&
      Number.isFinite(Number(warranty.vehicleMileage))
        ? `${Number(warranty.vehicleMileage).toLocaleString('fr-FR')} km`
        : '—',
    ],
    ['VIN :', warranty.vehicleVin || '—'],
  ];

  let sy = cardTop + 11.5;
  for (const [label, val] of specs) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(pdfSafeText(label), vx, sy);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafeText(val), vx + 30, sy);
    sy += 6.2;
  }

  y = cardTop + cardH + 6;

  // Warranty term summary boxes
  const boxGap = 4;
  const boxW = (contentWidth - boxGap * 3) / 4;
  const termBoxes: [string, string][] = [
    ['DATE DE DEBUT', formatWarrantyFrDate(warranty.startDate)],
    ['DUREE', `${warranty.durationMonths || 0} mois`],
    ['DATE DE FIN', formatWarrantyFrDate(warranty.endDate)],
    [
      'PLAFOND KM',
      Number(warranty.mileageLimitKm) > 0
        ? `${Number(warranty.mileageLimitKm).toLocaleString('fr-FR')} km`
        : 'Illimite',
    ],
  ];
  termBoxes.forEach(([lbl, val], idx) => {
    const bx = margin + idx * (boxW + boxGap);
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(bx, y, boxW, 14, 1.5, 1.5, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text(lbl, bx + 3, y + 4.8);
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(pdfSafeText(val), bx + 3, y + 10.8);
  });
  y += 20;

  // Covered components
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('ORGANES COUVERTS PAR LA GARANTIE', margin, y);
  y += 4;

  const compLabels = (warranty.coveredComponents || []).map((c) => getWarrantyComponentDocLabel(c));
  const compText =
    compLabels.length > 0
      ? compLabels.map((c) => `[x] ${c}`).join('   |   ')
      : 'Aucun organe selectionne';
  const wrappedComps = doc.splitTextToSize(pdfSafeText(compText), contentWidth - 6) as string[];
  const compBoxH = Math.max(12, wrappedComps.length * 4.8 + 5);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(margin, y, contentWidth, compBoxH, 1.5, 1.5, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(15, 23, 42);
  doc.text(wrappedComps, margin + 3, y + 5.5);
  y += compBoxH + 6;

  // Conditions & exclusions
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('CONDITIONS ET EXCLUSIONS', margin, y);
  y += 4;

  const condLines = doc.splitTextToSize(
    pdfSafeText(warranty.conditionsText || ''),
    contentWidth
  ) as string[];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  for (const line of condLines) {
    if (y > 240) {
      doc.addPage();
      y = 18;
    }
    doc.text(line, margin, y);
    y += 4;
  }

  y = Math.max(y + 6, 232);
  if (y > 250) {
    doc.addPage();
    y = 20;
  }

  // Dual signature boxes
  const sigW = (contentWidth - 8) / 2;
  const sigH = 34;
  doc.setDrawColor(148, 163, 184);
  doc.setFillColor(255, 255, 255);
  doc.roundedRect(margin, y, sigW, sigH, 2, 2, 'FD');
  doc.roundedRect(margin + sigW + 8, y, sigW, sigH, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  doc.text('CACHET ET SIGNATURE DU VENDEUR', margin + 4, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(pdfSafeText(seller.name), margin + 4, y + 9.5);

  if (seller.signatureDataUrl) {
    try {
      const kind = seller.signatureDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      const props = doc.getImageProperties(seller.signatureDataUrl);
      const scale = Math.min(44 / Math.max(1, props.width), 18 / Math.max(1, props.height));
      doc.addImage(
        seller.signatureDataUrl,
        kind,
        margin + 4,
        y + 12,
        props.width * scale,
        props.height * scale
      );
    } catch {
      // ignore signature image errors
    }
  }

  const buyerSigX = margin + sigW + 8 + 4;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text("SIGNATURE DE L'ACHETEUR", buyerSigX, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('Precedee de la mention "Lu et approuve"', buyerSigX, y + 9.5);

  const safePlate = (warranty.vehiclePlate || 'VEHICULE').replace(/[^a-zA-Z0-9_-]/g, '');
  doc.save(`Garantie_${displayNum}_${safePlate}.pdf`);
}
