export const EQUIPMENT_CATEGORY_KEYS = [
  'Extérieur',
  'Intérieur',
  'Confort',
  'Sécurité',
  'Antivol',
  'Autres',
] as const;

export type EquipmentCategoryKey = (typeof EQUIPMENT_CATEGORY_KEYS)[number];

export const EQUIPMENT_CATALOG: Record<EquipmentCategoryKey, readonly string[]> = {
  Extérieur: [
    'Jantes alliage',
    'Peinture métallisée',
    'Rétroviseurs électriques',
    'Rétroviseurs rabattables électriquement',
    'Rétroviseurs dégivrants',
    'Toit ouvrant',
    'Toit panoramique',
    'Phares LED',
    'Phares Xénon / Bi-Xénon',
    'Feux de jour LED',
    'Projecteurs antibrouillard',
    'Allumage automatique des feux',
    'Essuie-glaces automatiques',
    'Barres de toit',
    'Vitres surteintées',
    'Attelage',
    'Hayon électrique',
    'Caméra de recul',
    'Caméra 360°',
    'Radar de recul',
    "Radar d'aide au stationnement avant",
    'Aide au stationnement automatique (Park Assist)',
    'Becquet arrière',
  ],
  Intérieur: [
    'Climatisation manuelle',
    'Climatisation automatique',
    'Climatisation automatique multi-zone',
    'Sellerie cuir',
    'Sellerie semi-cuir / tissu',
    'Sellerie Alcantara',
    'Sièges sport',
    'Sièges électriques',
    'Sièges à mémoire',
    'Sièges chauffants',
    'Sièges ventilés',
    'Volant cuir',
    'Volant multifonction',
    'Volant chauffant',
    'Palettes au volant',
    'Vitres électriques avant',
    'Vitres électriques arrière',
    'Banquette rabattable 1/3 - 2/3',
    'Accoudoir central avant',
    'Accoudoir central arrière',
    'Rétroviseur intérieur électrochrome',
    "Éclairage d'ambiance",
    'Prise 12V / USB',
    'Tapis de sol',
  ],
  Confort: [
    'Régulateur de vitesse',
    'Régulateur de vitesse adaptatif (ACC)',
    'Limiteur de vitesse',
    'Système de navigation GPS',
    'Écran tactile multimédia',
    'Apple CarPlay / Android Auto',
    'Bluetooth / Kit mains libres',
    'Chargeur téléphone par induction',
    'Affichage tête haute (HUD)',
    'Compteur numérique (Virtual Cockpit)',
    'Démarrage sans clé (Keyless)',
    'Ouverture / fermeture sans clé',
    'Frein de parking électrique',
    'Système Start & Stop',
    'Direction assistée',
    'Commandes vocales',
    'Système audio Hi-Fi',
    'Radio numérique DAB+',
    'Chauffage auxiliaire / Webasto',
  ],
  Sécurité: [
    'ABS',
    'ESP / Contrôle de trajectoire',
    'Airbags frontaux',
    'Airbags latéraux',
    'Airbags rideaux',
    "Freinage automatique d'urgence (AEB)",
    'Alerte de franchissement de ligne',
    'Maintien actif dans la voie',
    "Détecteur d'angle mort",
    'Reconnaissance des panneaux de signalisation',
    'Détecteur de fatigue conducteur',
    'Aide au démarrage en côte',
    'Contrôle de pression des pneus (TPMS)',
    'Fixations ISOFIX',
    'Feux de route automatiques',
    "Appel d'urgence (eCall)",
    'Roue de secours / Kit anti-crevaison',
  ],
  Antivol: [
    'Alarme volumétrique / périmétrique',
    'Anti-démarrage électronique',
    'Verrouillage centralisé à distance',
    'Verrouillage automatique des portes en roulant',
    'Traceur GPS / Géolocalisation',
    'Gravure des vitres',
    'Écrous antivol',
    'Coupe-circuit',
  ],
  Autres: [
    "Carnet d'entretien complet",
    "Factures d'entretien disponibles",
    'Véhicule non-fumeur',
    'Double des clés',
    'Contrôle technique OK',
    'Première main',
    'Véhicule origine France',
    'Véhicule révisé et garanti',
    'Câble de recharge (Mode 2 / Mode 3)',
    'Pneus 4 saisons / Hiver',
  ],
};

export const VEHICLE_CONDITION_OPTIONS = [
  'Neuf',
  'Très bon état',
  'Bon état',
  'État satisfaisant',
  'À réviser',
] as const;

export const VEHICLE_PAINT_TYPE_OPTIONS = [
  'Opaque',
  'Métallisée',
  'Nacrée',
  'Mat',
  'Vernie',
] as const;

export const VEHICLE_SEAT_MATERIAL_OPTIONS = [
  'Alcantara',
  'Cuir',
  'Cuir/alcantara',
  'Cuir/tissu',
  'Drap',
  'Simili cuir',
  'Tissu',
] as const;

export const VEHICLE_REPAIRS_OPTIONS = [
  'Amortisseurs',
  'Batterie',
  'Boite de vitesses',
  'Carburateur',
  'Carrosserie',
  'Démarreur',
  'Direction',
  'Distribution',
  'Échappement',
  'Embrayage',
  'Freins',
  'Injection',
  'Moteur',
  'Peinture',
  'Pneus',
  'Radiateur',
  'Suspension',
  'Transmission',
] as const;

function normalizeSearchKey(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

const ITEM_TO_CATEGORY_MAP: Map<string, EquipmentCategoryKey> = (() => {
  const map = new Map<string, EquipmentCategoryKey>();
  for (const category of EQUIPMENT_CATEGORY_KEYS) {
    for (const item of EQUIPMENT_CATALOG[category]) {
      map.set(normalizeSearchKey(item), category);
    }
  }
  return map;
})();

export function sanitizeStringList(
  raw: unknown,
  maxItems = 150,
  maxItemLength = 80
): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const cleaned = entry.trim().replace(/\s+/g, ' ').slice(0, maxItemLength);
    if (!cleaned) continue;
    const key = normalizeSearchKey(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= maxItems) break;
  }

  return result;
}

export function resolveEquipmentCategory(item: string): EquipmentCategoryKey {
  return ITEM_TO_CATEGORY_MAP.get(normalizeSearchKey(item)) || 'Autres';
}

export function getEquipmentCountByCategory(
  selected: readonly string[]
): Record<EquipmentCategoryKey, number> {
  const counts: Record<EquipmentCategoryKey, number> = {
    Extérieur: 0,
    Intérieur: 0,
    Confort: 0,
    Sécurité: 0,
    Antivol: 0,
    Autres: 0,
  };
  for (const item of sanitizeStringList(selected)) {
    const category = resolveEquipmentCategory(item);
    counts[category] += 1;
  }
  return counts;
}

export function filterEquipmentByCategoryAndSearch(
  category: EquipmentCategoryKey,
  query: string
): string[] {
  const items = EQUIPMENT_CATALOG[category];
  const normalizedQuery = normalizeSearchKey(query);
  if (!normalizedQuery) return [...items];
  return items.filter((item) => normalizeSearchKey(item).includes(normalizedQuery));
}

export function clearEquipmentCategory(
  selected: readonly string[],
  category: EquipmentCategoryKey
): string[] {
  const clean = sanitizeStringList(selected);
  return clean.filter((item) => resolveEquipmentCategory(item) !== category);
}

export function toggleEquipmentItem(
  selected: readonly string[],
  item: string
): string[] {
  const clean = sanitizeStringList(selected);
  const targetKey = normalizeSearchKey(item);
  const exists = clean.some((entry) => normalizeSearchKey(entry) === targetKey);
  if (exists) {
    return clean.filter((entry) => normalizeSearchKey(entry) !== targetKey);
  }
  return sanitizeStringList([...clean, item]);
}

export function groupEquipmentsByCategory(
  selected: unknown
): Array<{ category: EquipmentCategoryKey; items: string[] }> {
  const clean = sanitizeStringList(selected);
  if (clean.length === 0) return [];

  const buckets: Record<EquipmentCategoryKey, string[]> = {
    Extérieur: [],
    Intérieur: [],
    Confort: [],
    Sécurité: [],
    Antivol: [],
    Autres: [],
  };

  for (const item of clean) {
    buckets[resolveEquipmentCategory(item)].push(item);
  }

  return EQUIPMENT_CATEGORY_KEYS.map((category) => ({
    category,
    items: buckets[category],
  })).filter((group) => group.items.length > 0);
}
