import { Language, pickLocalized } from './i18nUtils';

export const EQUIPMENT_CATEGORY_KEYS = [
  'Extérieur',
  'Intérieur',
  'Confort',
  'Sécurité',
  'Antivol',
  'Autres',
] as const;

export type EquipmentCategoryKey = (typeof EQUIPMENT_CATEGORY_KEYS)[number];

export interface EquipmentSubgroupDefinition {
  id: string;
  labels: Record<Language, string>;
  items: readonly string[];
}

export interface EquipmentTemplate {
  id: string;
  name: string;
  items: string[];
  isDefault?: boolean;
  isDeleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CustomEquipmentOption {
  id: string;
  label: string;
  category: EquipmentCategoryKey;
  createdAt?: string;
}

export const EQUIPMENT_SUBGROUPS: Record<
  EquipmentCategoryKey,
  readonly EquipmentSubgroupDefinition[]
> = {
  Extérieur: [
    {
      id: 'ext_lighting',
      labels: {
        fr: 'Optique & Éclairage',
        ru: 'Оптика и освещение',
        hy: 'Լուսավորություն և օպտիկա',
        ka: 'ოპტიკა და განათება',
      },
      items: [
        'Phares LED',
        'Phares Matrix LED',
        'Phares Laser',
        'Phares Xénon / Bi-Xénon',
        'Phares directionnels',
        'Feux de jour LED',
        'Feux arrière LED',
        'Projecteurs antibrouillard',
        'Lave-phares',
        'Allumage automatique des feux',
        "Éclairage d'accueil (Follow-me-home)",
      ],
    },
    {
      id: 'ext_body_wheels',
      labels: {
        fr: 'Carrosserie, Jantes & Toit',
        ru: 'Кузов, диски и крыша',
        hy: 'Թափք, սկավառակներ և տանիք',
        ka: 'ძარა, დისკები და სახურავი',
      },
      items: [
        'Jantes alliage',
        'Jantes alliage 17"',
        'Jantes alliage 18"',
        'Jantes alliage 19"+',
        'Peinture métallisée',
        'Peinture nacrée / spéciale',
        'Pack Sport / S-Line / AMG / M',
        'Kit carrosserie',
        'Becquet arrière',
        'Étriers de frein peints',
        "Double sortie d'échappement",
        'Toit ouvrant',
        'Toit panoramique',
        'Toit panoramique ouvrant',
        'Barres de toit',
        'Marchepieds',
      ],
    },
    {
      id: 'ext_mirrors_glass',
      labels: {
        fr: 'Rétroviseurs, Vitrage & Accès',
        ru: 'Зеркала, остекление и двери',
        hy: 'Հայելիներ, ապակիներ և դռներ',
        ka: 'სარკეები, მინები და კარები',
      },
      items: [
        'Rétroviseurs électriques',
        'Rétroviseurs rabattables électriquement',
        'Rétroviseurs dégivrants',
        'Rétroviseurs à mémoire',
        'Vitres surteintées',
        'Vitrage acoustique / athermique',
        'Pare-brise chauffant',
        'Essuie-glaces automatiques',
        'Hayon électrique',
        'Hayon mains libres',
        'Portes latérales coulissantes électriques',
        'Fermeture assistée des portes (Soft-Close)',
        'Attelage',
        'Attelage amovible / électrique',
      ],
    },
    {
      id: 'ext_parking',
      labels: {
        fr: 'Stationnement & Caméras',
        ru: 'Парковка и камеры',
        hy: 'Կայանում և տեսախցիկներ',
        ka: 'პარკირება და კამერები',
      },
      items: [
        'Radar de recul',
        "Radar d'aide au stationnement avant",
        'Aide au stationnement 360°',
        'Caméra de recul',
        'Caméra avant',
        'Caméra 360°',
        'Aide au stationnement automatique (Park Assist)',
        'Stationnement à distance',
      ],
    },
  ],
  Intérieur: [
    {
      id: 'int_climate',
      labels: {
        fr: "Climatisation & Qualité de l'air",
        ru: 'Климат-контроль и воздух',
        hy: 'Կլիմատ-կոնտրոլ և օդ',
        ka: 'კლიმატ-კონტროლი და ჰაერი',
      },
      items: [
        'Climatisation manuelle',
        'Climatisation automatique',
        'Climatisation automatique bi-zone',
        'Climatisation automatique multi-zone',
        'Climatisation arrière indépendante',
        "Purificateur / Ioniseur d'air",
        'Pare-soleil arrière',
      ],
    },
    {
      id: 'int_seats',
      labels: {
        fr: 'Sellerie & Sièges',
        ru: 'Обивка и сиденья',
        hy: 'Սրահի պաստառ և նստատեղեր',
        ka: 'სალონის მასალა და სავარძლები',
      },
      items: [
        'Sellerie tissu',
        'Sellerie semi-cuir / tissu',
        'Sellerie cuir',
        'Sellerie cuir Nappa / étendu',
        'Sellerie Alcantara',
        'Sièges sport',
        'Sièges baquets',
        'Sièges électriques',
        'Sièges à mémoire',
        'Sièges chauffants',
        'Sièges arrière chauffants',
        'Sièges ventilés',
        'Sièges massants',
        'Réglage lombaire électrique',
        'Banquette rabattable 1/3 - 2/3',
        'Banquette arrière coulissante',
        'Trappe à skis',
        '7 places / 3e rangée de sièges',
      ],
    },
    {
      id: 'int_cockpit_trim',
      labels: {
        fr: 'Volant, Finitions & Connectique',
        ru: 'Руль, отделка салона и разъёмы',
        hy: 'Ղեկ, հարդարում և միակցիչներ',
        ka: 'საჭე, გაფორმება და პორტები',
      },
      items: [
        'Volant cuir',
        'Volant sport / méplat',
        'Volant multifonction',
        'Volant chauffant',
        'Volant réglable électriquement',
        'Palettes au volant',
        'Vitres électriques avant',
        'Vitres électriques arrière',
        'Accoudoir central avant',
        'Accoudoir central arrière',
        'Rétroviseur intérieur électrochrome',
        'Ciel de toit noir / Alcantara',
        'Inserts décoratifs aluminium / carbone / bois',
        'Pédalier sport aluminium',
        'Seuils de porte éclairés',
        "Éclairage d'ambiance",
        "Éclairage d'ambiance multicolore",
        'Prise 12V / USB',
        'Prise 230V',
        'Tapis de sol',
        'Tapis de coffre',
      ],
    },
  ],
  Confort: [
    {
      id: 'conf_multimedia',
      labels: {
        fr: 'Multimédia, Navigation & Audio',
        ru: 'Мультимедиа, навигация и аудио',
        hy: 'Մուլտիմեդիա, նավիգացիա և աուդիո',
        ka: 'მულტიმედია, ნავიგაცია და აუდიო',
      },
      items: [
        'Écran tactile multimédia',
        'Grand écran tactile HD',
        'Système de navigation GPS',
        'Apple CarPlay / Android Auto',
        'Apple CarPlay / Android Auto sans fil',
        'Bluetooth / Kit mains libres',
        'Radio numérique DAB+',
        'Système audio Hi-Fi',
        'Système audio premium (Bose / Harman Kardon / Focal)',
        'Commandes vocales',
        'Chargeur téléphone par induction',
        'Écrans multimédia arrière',
        'Point d’accès Wi-Fi / Services connectés',
      ],
    },
    {
      id: 'conf_access',
      labels: {
        fr: 'Instrumentation & Accès sans clé',
        ru: 'Приборная панель и бесключевой доступ',
        hy: 'Վահանակ և անբանալի մուտք',
        ka: 'პანელი და უგასაღებო წვდომა',
      },
      items: [
        'Compteur numérique (Virtual Cockpit)',
        'Affichage tête haute (HUD)',
        'Démarrage sans clé (Keyless)',
        'Ouverture / fermeture sans clé',
        'Clé digitale sur smartphone',
        'Frein de parking électrique',
        'Fonction Auto-Hold',
      ],
    },
    {
      id: 'conf_driving',
      labels: {
        fr: 'Aides à la conduite & Confort mécanique',
        ru: 'Круиз, подвеска и комфорт вождения',
        hy: 'Կրուիզ, կախոց և վարման հարմարավետություն',
        ka: 'კრუიზი, დაკიდება და მართვის კომფორტი',
      },
      items: [
        'Régulateur de vitesse',
        'Régulateur de vitesse adaptatif (ACC)',
        'Limiteur de vitesse',
        'Conduite semi-autonome (Traffic Jam Assist)',
        'Sélecteur de modes de conduite',
        'Suspension pilotée / adaptative',
        'Suspension pneumatique',
        'Direction assistée',
        'Direction dynamique / roues arrière directrices',
        'Système Start & Stop',
        'Chauffage auxiliaire / Webasto',
        'Pompe à chaleur (VE / Hybride)',
      ],
    },
  ],
  Sécurité: [
    {
      id: 'sec_active',
      labels: {
        fr: 'Freinage, Stabilité & Pneus',
        ru: 'Торможение, стабилизация и шины',
        hy: 'Արգելակում, կայունություն և անվադողեր',
        ka: 'დამუხრუჭება, სტაბილიზაცია და საბურავები',
      },
      items: [
        'ABS',
        'ESP / Contrôle de trajectoire',
        'Antipatinage (ASR)',
        'Répartiteur électronique de freinage (REF)',
        "Aide au freinage d'urgence (AFU)",
        "Freinage automatique d'urgence (AEB)",
        'Détection piétons / cyclistes',
        'Aide au démarrage en côte',
        'Contrôle de vitesse en descente',
        'Contrôle de pression des pneus (TPMS)',
      ],
    },
    {
      id: 'sec_adas',
      labels: {
        fr: 'Aides à la conduite & Prévention',
        ru: 'Ассистенты водителя и предотвращение ДТП',
        hy: 'Վարորդի օգնականներ և կանխարգելում',
        ka: 'მძღოლის ასისტენტები და პრევენცია',
      },
      items: [
        'Alerte de franchissement de ligne',
        'Maintien actif dans la voie',
        'Centrage dans la voie',
        "Détecteur d'angle mort",
        'Alerte de trafic transversal arrière',
        'Reconnaissance des panneaux de signalisation',
        'Détecteur de fatigue conducteur',
        'Feux de route automatiques',
        'Caméra de vision nocturne',
        'Système pré-collision (Pre-Safe)',
      ],
    },
    {
      id: 'sec_passive',
      labels: {
        fr: 'Airbags, ISOFIX & Urgence',
        ru: 'Подушки безопасности, ISOFIX и экстренная связь',
        hy: 'Անվտանգության բարձիկներ, ISOFIX և շտապ օգնություն',
        ka: 'უსაფრთხოების ბალიშები, ISOFIX და გადაუდებელი ზარი',
      },
      items: [
        'Airbags frontaux',
        'Airbags latéraux',
        'Airbags rideaux',
        'Airbag genoux conducteur',
        'Airbags latéraux arrière',
        'Fixations ISOFIX',
        'Fixation ISOFIX siège passager avant',
        "Appel d'urgence (eCall)",
        'Roue de secours / Kit anti-crevaison',
        'Pneus Runflat',
      ],
    },
  ],
  Antivol: [
    {
      id: 'anti_electronic',
      labels: {
        fr: 'Alarme & Verrouillage',
        ru: 'Сигнализация и блокировка',
        hy: 'Ազդանշանային համակարգ և արգելափակում',
        ka: 'სიგნალიზაცია და ბლოკირება',
      },
      items: [
        'Alarme volumétrique / périmétrique',
        'Alarme anti-soulèvement',
        "Alarme d'origine constructeur",
        'Anti-démarrage électronique',
        'Verrouillage centralisé à distance',
        'Verrouillage automatique des portes en roulant',
        'Supercondamnation des portes',
        'Coupe-circuit',
      ],
    },
    {
      id: 'anti_tracking',
      labels: {
        fr: 'Traçage & Protection mécanique',
        ru: 'Геолокация и механическая защита',
        hy: 'Հետագծում և մեխանիկական պաշտպանություն',
        ka: 'თრექინგი და მექანიკური დაცვა',
      },
      items: [
        'Traceur GPS / Géolocalisation',
        'Boîtier télématique connecté',
        'Gravure des vitres',
        'Écrous antivol',
        'Vitrage feuilleté anti-effraction',
      ],
    },
  ],
  Autres: [
    {
      id: 'oth_history',
      labels: {
        fr: 'Historique, Documents & Conformité',
        ru: 'История обслуживания, документы и ключи',
        hy: 'Պատմություն, փաստաթղթեր և բանալիներ',
        ka: 'ისტორია, დოკუმენტები და გასაღებები',
      },
      items: [
        "Carnet d'entretien complet",
        "Factures d'entretien disponibles",
        'Véhicule non-fumeur',
        'Double des clés',
        'Contrôle technique OK',
        'Première main',
        'Véhicule origine France',
        'Véhicule révisé et garanti',
        'Garantie constructeur en cours',
      ],
    },
    {
      id: 'oth_extra',
      labels: {
        fr: 'Équipements complémentaires & Recharge',
        ru: 'Дополнительно, шины и зарядка',
        hy: 'Լրացուցիչ սարքավորումներ և լիցքավորում',
        ka: 'დამატებითი აღჭურვილობა და დამუხტვა',
      },
      items: [
        'Câble de recharge (Mode 2 / Mode 3)',
        'Câble de recharge domestique (Prise renforcée)',
        'Chargeur embarqué 11 kW / 22 kW',
        'Pneus 4 saisons / Hiver',
        'Jeu complet de roues hiver',
        'Chaînes / Chaussettes à neige',
        'Kit de sécurité (gilet, triangle, extincteur)',
      ],
    },
  ],
};

export const EQUIPMENT_CATALOG: Record<EquipmentCategoryKey, readonly string[]> = {
  Extérieur: EQUIPMENT_SUBGROUPS.Extérieur.flatMap((group) => group.items),
  Intérieur: EQUIPMENT_SUBGROUPS.Intérieur.flatMap((group) => group.items),
  Confort: EQUIPMENT_SUBGROUPS.Confort.flatMap((group) => group.items),
  Sécurité: EQUIPMENT_SUBGROUPS.Sécurité.flatMap((group) => group.items),
  Antivol: EQUIPMENT_SUBGROUPS.Antivol.flatMap((group) => group.items),
  Autres: EQUIPMENT_SUBGROUPS.Autres.flatMap((group) => group.items),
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

export const DEFAULT_EQUIPMENT_TEMPLATE_IDS = new Set<string>([
  'tpl_eq_basic',
  'tpl_eq_comfort',
  'tpl_eq_max',
]);

export const MAX_EQUIPMENT_TEMPLATES = 50;
export const MAX_CUSTOM_EQUIPMENTS = 150;

export function normalizeSearchKey(value: string): string {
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

export function sanitizeCustomEquipments(raw: unknown): CustomEquipmentOption[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: CustomEquipmentOption[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Partial<CustomEquipmentOption>;
    if (typeof record.label !== 'string') continue;
    const label = record.label.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (!label) continue;
    const key = normalizeSearchKey(label);
    if (seen.has(key) || ITEM_TO_CATEGORY_MAP.has(key)) continue;
    seen.add(key);
    const category = EQUIPMENT_CATEGORY_KEYS.includes(record.category as EquipmentCategoryKey)
      ? (record.category as EquipmentCategoryKey)
      : 'Autres';
    const id =
      typeof record.id === 'string' && record.id.trim()
        ? record.id.trim().slice(0, 80)
        : `ceq_${result.length}_${Date.now()}`;
    result.push({
      id,
      label,
      category,
      ...(typeof record.createdAt === 'string' ? { createdAt: record.createdAt.slice(0, 50) } : {}),
    });
    if (result.length >= MAX_CUSTOM_EQUIPMENTS) break;
  }

  return result;
}

export function getDefaultEquipmentTemplates(lang: Language = 'fr'): EquipmentTemplate[] {
  return [
    {
      id: 'tpl_eq_basic',
      name: pickLocalized(lang, {
        fr: 'Essentielle',
        ru: 'Базовая',
        hy: 'Հիմնական',
        ka: 'საბազისო',
      }),
      isDefault: true,
      items: [
        'Rétroviseurs électriques',
        'Feux de jour LED',
        'Climatisation manuelle',
        'Vitres électriques avant',
        'Direction assistée',
        'Régulateur de vitesse',
        'Limiteur de vitesse',
        'Bluetooth / Kit mains libres',
        'Prise 12V / USB',
        'ABS',
        'ESP / Contrôle de trajectoire',
        'Airbags frontaux',
        'Airbags latéraux',
        'Fixations ISOFIX',
        'Anti-démarrage électronique',
        'Verrouillage centralisé à distance',
        'Double des clés',
      ],
    },
    {
      id: 'tpl_eq_comfort',
      name: pickLocalized(lang, {
        fr: 'Confort',
        ru: 'Комфорт',
        hy: 'Կոմֆորտ',
        ka: 'კომფორტი',
      }),
      isDefault: true,
      items: [
        'Jantes alliage',
        'Phares LED',
        'Feux de jour LED',
        'Allumage automatique des feux',
        'Essuie-glaces automatiques',
        'Rétroviseurs électriques',
        'Rétroviseurs rabattables électriquement',
        'Rétroviseurs dégivrants',
        'Vitres surteintées',
        'Radar de recul',
        "Radar d'aide au stationnement avant",
        'Caméra de recul',
        'Climatisation automatique bi-zone',
        'Sellerie semi-cuir / tissu',
        'Volant cuir',
        'Volant multifonction',
        'Vitres électriques avant',
        'Vitres électriques arrière',
        'Accoudoir central avant',
        'Rétroviseur intérieur électrochrome',
        'Écran tactile multimédia',
        'Système de navigation GPS',
        'Apple CarPlay / Android Auto',
        'Bluetooth / Kit mains libres',
        'Démarrage sans clé (Keyless)',
        'Frein de parking électrique',
        'Régulateur de vitesse',
        'Limiteur de vitesse',
        'ABS',
        'ESP / Contrôle de trajectoire',
        'Airbags frontaux',
        'Airbags latéraux',
        'Airbags rideaux',
        "Freinage automatique d'urgence (AEB)",
        'Alerte de franchissement de ligne',
        'Aide au démarrage en côte',
        'Contrôle de pression des pneus (TPMS)',
        'Fixations ISOFIX',
        'Verrouillage centralisé à distance',
        'Verrouillage automatique des portes en roulant',
        "Carnet d'entretien complet",
        'Double des clés',
      ],
    },
    {
      id: 'tpl_eq_max',
      name: pickLocalized(lang, {
        fr: 'Toutes options',
        ru: 'Максимальная',
        hy: 'Առավելագույն',
        ka: 'მაქსიმალური',
      }),
      isDefault: true,
      items: [
        'Phares Matrix LED',
        'Feux de jour LED',
        'Feux arrière LED',
        'Allumage automatique des feux',
        'Essuie-glaces automatiques',
        'Jantes alliage 18"',
        'Peinture métallisée',
        'Toit panoramique ouvrant',
        'Rétroviseurs rabattables électriquement',
        'Rétroviseurs dégivrants',
        'Rétroviseurs à mémoire',
        'Vitres surteintées',
        'Hayon électrique',
        'Hayon mains libres',
        'Aide au stationnement 360°',
        'Caméra 360°',
        'Aide au stationnement automatique (Park Assist)',
        'Climatisation automatique multi-zone',
        'Sellerie cuir',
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
        'Accoudoir central avant',
        'Accoudoir central arrière',
        'Rétroviseur intérieur électrochrome',
        "Éclairage d'ambiance multicolore",
        'Grand écran tactile HD',
        'Système de navigation GPS',
        'Apple CarPlay / Android Auto sans fil',
        'Bluetooth / Kit mains libres',
        'Radio numérique DAB+',
        'Système audio premium (Bose / Harman Kardon / Focal)',
        'Chargeur téléphone par induction',
        'Compteur numérique (Virtual Cockpit)',
        'Affichage tête haute (HUD)',
        'Démarrage sans clé (Keyless)',
        'Ouverture / fermeture sans clé',
        'Frein de parking électrique',
        'Fonction Auto-Hold',
        'Régulateur de vitesse adaptatif (ACC)',
        'Sélecteur de modes de conduite',
        'ABS',
        'ESP / Contrôle de trajectoire',
        'Airbags frontaux',
        'Airbags latéraux',
        'Airbags rideaux',
        "Freinage automatique d'urgence (AEB)",
        'Maintien actif dans la voie',
        "Détecteur d'angle mort",
        'Reconnaissance des panneaux de signalisation',
        'Détecteur de fatigue conducteur',
        'Feux de route automatiques',
        'Contrôle de pression des pneus (TPMS)',
        'Fixations ISOFIX',
        "Appel d'urgence (eCall)",
        'Alarme volumétrique / périmétrique',
        'Anti-démarrage électronique',
        'Verrouillage centralisé à distance',
        'Écrous antivol',
        "Carnet d'entretien complet",
        "Factures d'entretien disponibles",
        'Véhicule non-fumeur',
        'Double des clés',
      ],
    },
  ];
}

export function sanitizeEquipmentTemplates(raw: unknown): EquipmentTemplate[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const result: EquipmentTemplate[] = [];

  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Partial<EquipmentTemplate>;
    const id =
      typeof record.id === 'string' && record.id.trim()
        ? record.id.trim().slice(0, 80)
        : `tpl_eq_${result.length}_${Date.now()}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const isDefault = Boolean(record.isDefault || DEFAULT_EQUIPMENT_TEMPLATE_IDS.has(id));
    const isDeleted = Boolean(record.isDeleted);
    const name =
      typeof record.name === 'string'
        ? record.name.trim().replace(/\s+/g, ' ').slice(0, 60)
        : '';

    if (!name && !isDeleted) continue;

    const items = sanitizeStringList(record.items, 150, 80);
    if (items.length === 0 && !isDeleted) continue;

    result.push({
      id,
      name: name || id,
      items,
      ...(isDefault ? { isDefault: true } : {}),
      ...(isDeleted ? { isDeleted: true } : {}),
      ...(typeof record.createdAt === 'string' ? { createdAt: record.createdAt.slice(0, 50) } : {}),
      ...(typeof record.updatedAt === 'string' ? { updatedAt: record.updatedAt.slice(0, 50) } : {}),
    });
    if (result.length >= MAX_EQUIPMENT_TEMPLATES) break;
  }

  return result;
}

export function mergeEquipmentTemplatesWithDefaults(
  stored: unknown,
  lang: Language = 'fr'
): EquipmentTemplate[] {
  const defaults = getDefaultEquipmentTemplates(lang);
  const cleanedStored = sanitizeEquipmentTemplates(stored);
  const storedById = new Map<string, EquipmentTemplate>();
  for (const tpl of cleanedStored) {
    storedById.set(tpl.id, tpl);
  }

  const merged: EquipmentTemplate[] = [];
  for (const def of defaults) {
    const override = storedById.get(def.id);
    if (override) {
      if (!override.isDeleted) {
        merged.push({
          ...def,
          ...override,
          isDefault: true,
        });
      }
      storedById.delete(def.id);
    } else {
      merged.push(def);
    }
  }

  for (const custom of storedById.values()) {
    if (!custom.isDeleted) {
      merged.push(custom);
    }
  }

  return merged;
}

export function createEquipmentTemplateRecord(
  stored: unknown,
  rawName: string,
  items: readonly string[],
  lang: Language = 'fr'
):
  | { ok: true; template: EquipmentTemplate; nextStored: EquipmentTemplate[] }
  | { ok: false; error: 'empty_name' | 'duplicate_name' | 'empty_items' } {
  const name = rawName.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!name) return { ok: false, error: 'empty_name' };

  const cleanItems = sanitizeStringList(items, 150, 80);
  if (cleanItems.length === 0) return { ok: false, error: 'empty_items' };

  const visible = mergeEquipmentTemplatesWithDefaults(stored, lang);
  const nameKey = normalizeSearchKey(name);
  if (visible.some((tpl) => normalizeSearchKey(tpl.name) === nameKey)) {
    return { ok: false, error: 'duplicate_name' };
  }

  const now = new Date().toISOString();
  const template: EquipmentTemplate = {
    id: `tpl_eq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    items: cleanItems,
    isDefault: false,
    createdAt: now,
    updatedAt: now,
  };

  const cleanedStored = sanitizeEquipmentTemplates(stored);
  return {
    ok: true,
    template,
    nextStored: [...cleanedStored, template].slice(0, MAX_EQUIPMENT_TEMPLATES),
  };
}

export function renameEquipmentTemplateRecord(
  stored: unknown,
  templateId: string,
  rawNextName: string,
  lang: Language = 'fr'
):
  | { ok: true; nextStored: EquipmentTemplate[] }
  | { ok: false; error: 'empty_name' | 'duplicate_name' | 'not_found' } {
  const nextName = rawNextName.trim().replace(/\s+/g, ' ').slice(0, 60);
  if (!nextName) return { ok: false, error: 'empty_name' };

  const visible = mergeEquipmentTemplatesWithDefaults(stored, lang);
  const target = visible.find((tpl) => tpl.id === templateId);
  if (!target) return { ok: false, error: 'not_found' };

  const nameKey = normalizeSearchKey(nextName);
  if (visible.some((tpl) => tpl.id !== templateId && normalizeSearchKey(tpl.name) === nameKey)) {
    return { ok: false, error: 'duplicate_name' };
  }

  const now = new Date().toISOString();
  const cleanedStored = sanitizeEquipmentTemplates(stored);
  const existingIdx = cleanedStored.findIndex((tpl) => tpl.id === templateId);
  const updated: EquipmentTemplate = {
    ...target,
    name: nextName,
    updatedAt: now,
  };

  const nextStored =
    existingIdx >= 0
      ? cleanedStored.map((tpl, idx) => (idx === existingIdx ? updated : tpl))
      : [...cleanedStored, updated];

  return { ok: true, nextStored };
}

export function updateEquipmentTemplateItemsRecord(
  stored: unknown,
  templateId: string,
  items: readonly string[],
  lang: Language = 'fr'
):
  | { ok: true; nextStored: EquipmentTemplate[] }
  | { ok: false; error: 'empty_items' | 'not_found' } {
  const cleanItems = sanitizeStringList(items, 150, 80);
  if (cleanItems.length === 0) return { ok: false, error: 'empty_items' };

  const visible = mergeEquipmentTemplatesWithDefaults(stored, lang);
  const target = visible.find((tpl) => tpl.id === templateId);
  if (!target) return { ok: false, error: 'not_found' };

  const now = new Date().toISOString();
  const cleanedStored = sanitizeEquipmentTemplates(stored);
  const existingIdx = cleanedStored.findIndex((tpl) => tpl.id === templateId);
  const updated: EquipmentTemplate = {
    ...target,
    items: cleanItems,
    updatedAt: now,
  };

  const nextStored =
    existingIdx >= 0
      ? cleanedStored.map((tpl, idx) => (idx === existingIdx ? updated : tpl))
      : [...cleanedStored, updated];

  return { ok: true, nextStored };
}

export function deleteEquipmentTemplateRecord(
  stored: unknown,
  templateId: string,
  lang: Language = 'fr'
): EquipmentTemplate[] {
  const cleanedStored = sanitizeEquipmentTemplates(stored);
  const isDefault = DEFAULT_EQUIPMENT_TEMPLATE_IDS.has(templateId);

  if (!isDefault) {
    return cleanedStored.filter((tpl) => tpl.id !== templateId);
  }

  const def = getDefaultEquipmentTemplates(lang).find((t) => t.id === templateId);
  const existing = cleanedStored.find((t) => t.id === templateId);
  const tombstone: EquipmentTemplate = {
    id: templateId,
    name: existing?.name || def?.name || templateId,
    items: existing?.items || def?.items || [],
    isDefault: true,
    isDeleted: true,
    updatedAt: new Date().toISOString(),
  };

  return [...cleanedStored.filter((tpl) => tpl.id !== templateId), tombstone];
}

export function restoreDefaultEquipmentTemplatesRecord(stored: unknown): EquipmentTemplate[] {
  return sanitizeEquipmentTemplates(stored).filter(
    (tpl) => !(DEFAULT_EQUIPMENT_TEMPLATE_IDS.has(tpl.id) && tpl.isDeleted)
  );
}

export function hasDeletedDefaultEquipmentTemplates(stored: unknown): boolean {
  return sanitizeEquipmentTemplates(stored).some(
    (tpl) => DEFAULT_EQUIPMENT_TEMPLATE_IDS.has(tpl.id) && tpl.isDeleted
  );
}

export function addCustomEquipmentRecord(
  stored: unknown,
  rawLabel: string,
  category: EquipmentCategoryKey
):
  | { ok: true; item: CustomEquipmentOption; nextStored: CustomEquipmentOption[] }
  | { ok: false; error: 'empty_label' | 'duplicate_label' } {
  const label = rawLabel.trim().replace(/\s+/g, ' ').slice(0, 80);
  if (!label) return { ok: false, error: 'empty_label' };

  const key = normalizeSearchKey(label);
  const cleanedStored = sanitizeCustomEquipments(stored);
  if (ITEM_TO_CATEGORY_MAP.has(key) || cleanedStored.some((c) => normalizeSearchKey(c.label) === key)) {
    return { ok: false, error: 'duplicate_label' };
  }

  const item: CustomEquipmentOption = {
    id: `ceq_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label,
    category,
    createdAt: new Date().toISOString(),
  };

  return {
    ok: true,
    item,
    nextStored: [...cleanedStored, item].slice(0, MAX_CUSTOM_EQUIPMENTS),
  };
}

export function removeCustomEquipmentRecord(
  stored: unknown,
  idOrLabel: string
): CustomEquipmentOption[] {
  const key = normalizeSearchKey(idOrLabel);
  return sanitizeCustomEquipments(stored).filter(
    (item) => item.id !== idOrLabel && normalizeSearchKey(item.label) !== key
  );
}

export function resolveEquipmentCategory(
  item: string,
  customEquipments?: readonly CustomEquipmentOption[]
): EquipmentCategoryKey {
  const key = normalizeSearchKey(item);
  const builtIn = ITEM_TO_CATEGORY_MAP.get(key);
  if (builtIn) return builtIn;
  if (customEquipments && customEquipments.length > 0) {
    const customMatch = customEquipments.find((c) => normalizeSearchKey(c.label) === key);
    if (customMatch) return customMatch.category;
  }
  return 'Autres';
}

export function getCategoryAllItems(
  category: EquipmentCategoryKey,
  customEquipments?: readonly CustomEquipmentOption[]
): string[] {
  const builtIn = EQUIPMENT_CATALOG[category];
  if (!customEquipments || customEquipments.length === 0) {
    return [...builtIn];
  }
  const customInCat = customEquipments
    .filter((c) => c.category === category)
    .map((c) => c.label);
  return sanitizeStringList([...builtIn, ...customInCat], 300, 80);
}

export function getEquipmentCountByCategory(
  selected: readonly string[],
  customEquipments?: readonly CustomEquipmentOption[]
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
    const category = resolveEquipmentCategory(item, customEquipments);
    counts[category] += 1;
  }
  return counts;
}

export function filterEquipmentByCategoryAndSearch(
  category: EquipmentCategoryKey,
  query: string,
  customEquipments?: readonly CustomEquipmentOption[]
): string[] {
  const items = getCategoryAllItems(category, customEquipments);
  const normalizedQuery = normalizeSearchKey(query);
  if (!normalizedQuery) return items;
  return items.filter((item) => normalizeSearchKey(item).includes(normalizedQuery));
}

export function filterEquipmentSubgroupsByCategoryAndSearch(
  category: EquipmentCategoryKey,
  query: string,
  customEquipments?: readonly CustomEquipmentOption[],
  lang: Language = 'fr'
): Array<{ id: string; label: string; items: string[]; isCustom?: boolean }> {
  const normalizedQuery = normalizeSearchKey(query);
  const subgroups: Array<{ id: string; label: string; items: string[]; isCustom?: boolean }> =
    EQUIPMENT_SUBGROUPS[category].map((group) => {
      const filteredItems = normalizedQuery
        ? group.items.filter((item) => normalizeSearchKey(item).includes(normalizedQuery))
        : [...group.items];
      return {
        id: group.id,
        label: pickLocalized(lang, group.labels),
        items: filteredItems,
      };
    });

  if (customEquipments && customEquipments.length > 0) {
    const customInCat = customEquipments
      .filter((c) => c.category === category)
      .map((c) => c.label)
      .filter((label) => !normalizedQuery || normalizeSearchKey(label).includes(normalizedQuery));

    if (customInCat.length > 0) {
      subgroups.push({
        id: `${category}_custom`,
        label: pickLocalized(lang, {
          fr: 'Options personnalisées',
          ru: 'Пользовательские опции',
          hy: 'Օգտատիրոջ ընտրանքներ',
          ka: 'მომხმარებლის ოფციები',
        }),
        items: customInCat,
        isCustom: true,
      });
    }
  }

  return subgroups.filter((group) => group.items.length > 0);
}

export function clearEquipmentCategory(
  selected: readonly string[],
  category: EquipmentCategoryKey,
  customEquipments?: readonly CustomEquipmentOption[]
): string[] {
  const clean = sanitizeStringList(selected);
  return clean.filter((item) => resolveEquipmentCategory(item, customEquipments) !== category);
}

export function selectAllEquipmentInCategory(
  selected: readonly string[],
  category: EquipmentCategoryKey,
  customEquipments?: readonly CustomEquipmentOption[],
  onlyItems?: readonly string[]
): string[] {
  const clean = sanitizeStringList(selected);
  const itemsToAdd =
    onlyItems && onlyItems.length > 0
      ? onlyItems
      : getCategoryAllItems(category, customEquipments);
  return sanitizeStringList([...clean, ...itemsToAdd], 150, 80);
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

export function applyEquipmentTemplate(template: Pick<EquipmentTemplate, 'items'>): string[] {
  return sanitizeStringList(template.items, 150, 80);
}

export function areEquipmentListsEqual(a: readonly string[], b: readonly string[]): boolean {
  const cleanA = sanitizeStringList(a, 150, 80).map(normalizeSearchKey).sort();
  const cleanB = sanitizeStringList(b, 150, 80).map(normalizeSearchKey).sort();
  if (cleanA.length !== cleanB.length) return false;
  return cleanA.every((val, idx) => val === cleanB[idx]);
}

export function groupEquipmentsByCategory(
  selected: unknown,
  customEquipments?: readonly CustomEquipmentOption[]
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
    buckets[resolveEquipmentCategory(item, customEquipments)].push(item);
  }

  return EQUIPMENT_CATEGORY_KEYS.map((category) => ({
    category,
    items: buckets[category],
  })).filter((group) => group.items.length > 0);
}
