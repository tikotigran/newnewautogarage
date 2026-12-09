import heroGarageImage from '../../assets/images/landing_hero_garage_1795565942847.jpg';
import cloudWorkspaceImage from '../../assets/images/landing_cloud_workspace_1795565943282.jpg';
import localVaultImage from '../../assets/images/landing_local_vault_1795565943840.jpg';

export const LANDING_MEDIA = {
  heroGarageImage,
  cloudWorkspaceImage,
  localVaultImage,
};

export interface LandingFormatOption {
  id: 'cloud' | 'local';
  anchorId: string;
  kicker: string;
  badge?: string;
  title: string;
  subtitle: string;
  image: string;
  imageAlt: string;
  highlights: string[];
  ctaLabel: string;
}

export const LANDING_FORMAT_OPTIONS: LandingFormatOption[] = [
  {
    id: 'cloud',
    anchorId: 'version-cloud',
    kicker: 'Format 01 · Mobilité & équipe',
    title: 'Version Cloud (En ligne)',
    subtitle:
      'Accédez à votre stock et à vos dossiers véhicules depuis n’importe quel appareil, au parc comme en déplacement.',
    image: cloudWorkspaceImage,
    imageAlt: 'Poste de gestion AutoGarage Manager sur ordinateur portable et tablette en concession',
    highlights: [
      'Accès immédiat depuis PC, Mac, smartphone et tablette sans installation',
      'Synchronisation en temps réel entre vos vendeurs, préparateurs et associés',
      'Sauvegardes cloud chiffrées, historique d’audit et gestion multi-garages',
      'Mises à jour automatiques des barèmes fiscaux et modèles Cerfa officiels',
    ],
    ctaLabel: 'Essayer la version Cloud',
  },
  {
    id: 'local',
    anchorId: 'version-locale',
    kicker: 'Format 02 · Souveraineté totale',
    badge: 'Confidentialité maximale',
    title: 'Version PC Locale (100 % Hors-ligne / Coffre-fort)',
    subtitle:
      'Le logiciel s’installe directement sur votre ordinateur. 100 % de vos données financières, achats et calculs restent strictement sur votre disque dur.',
    image: localVaultImage,
    imageAlt: 'Station de travail locale sécurisée avec stockage chiffré sur disque dur',
    highlights: [
      'Stockage 100 % local sur votre disque dur : aucune donnée financière envoyée sur Internet ni dans le cloud',
      'Fonctionnement intégralement hors-ligne, y compris pour vos calculs de marge et impressions PDF',
      'Mises à jour applicatives simples en 1 clic dès qu’une nouvelle version est disponible',
      'Export local instantané de vos archives comptables (CSV, PDF, sauvegarde chiffrée)',
    ],
    ctaLabel: 'Demander la licence PC Locale',
  },
];

export interface LandingCapability {
  number: string;
  title: string;
  summary: string;
  bullets: string[];
  proofLabel: string;
}

export const LANDING_CAPABILITIES: LandingCapability[] = [
  {
    number: '01.',
    title: 'Gestion complète du parc et des remises en état',
    summary:
      'Centralisez chaque véhicule de l’achat à la cession : prix d’acquisition, fournisseurs, pièces détachées, main-d’œuvre atelier, contrôle technique et statut de préparation.',
    bullets: [
      'Suivi par étape : En préparation, En réparation, En vente, Vendu',
      'Historique détaillé des factures fournisseurs et frais annexes par immatriculation',
      'Tableau de bord clair du capital immobilisé et du coût de revient réel',
    ],
    proofLabel: 'Coût de revient recalculé à l’euro près à chaque dépense ajoutée',
  },
  {
    number: '02.',
    title: 'Calculateur de marge réelle et fiscalité française',
    summary:
      'Évitez les mauvaises surprises comptables : obtenez instantanément votre marge brute, vos prélèvements exacts et votre bénéfice net selon votre régime juridique en France.',
    bullets: [
      'TVA sur marge (article 297 A du CGI) et TVA totale gérées automatiquement',
      'Micro-entreprise Achat/Revente : cotisations URSSAF et versement libératoire sur CA',
      'Sociétés (SAS, SASU, SARL, EURL) : estimation IS progressif 15 % / 25 % et marge nette',
    ],
    proofLabel: 'Conforme aux régimes TVA sur marge, Micro-BIC et Société en France',
  },
  {
    number: '03.',
    title: 'Édition automatique Cerfa et factures conformes',
    summary:
      'Générez vos dossiers administratifs de vente en quelques secondes sans ressaisie manuelle : chaque champ véhicule, vendeur et acquéreur alimente directement vos documents officiels.',
    bullets: [
      'Auto-remplissage et export PDF des formulaires Cerfa (Cession 15776*02, Achat)',
      'Factures de vente B2B / B2C avec mentions légales et régime de TVA adaptés',
      'Archivage complet du dossier véhicule prêt pour contrôle ou transmission comptable',
    ],
    proofLabel: 'Dossier Cerfa + facture prêt à imprimer en moins de 30 secondes',
  },
];

export interface LandingPricingTier {
  id: 'decouverte' | 'pro_cloud' | 'licence_pc';
  name: string;
  subtitle: string;
  priceDisplay: string;
  billingNote: string;
  featured?: boolean;
  features: string[];
  ctaLabel: string;
  actionType: 'cloud_demo' | 'local_contact';
}

export const LANDING_PRICING_TIERS: LandingPricingTier[] = [
  {
    id: 'decouverte',
    name: 'Découverte (Gratuit)',
    subtitle: 'Pour tester la prise en main et suivre vos premiers véhicules en stock.',
    priceDisplay: '0 €',
    billingNote: 'Gratuit · Configuration tarifaire modifiable ultérieurement',
    features: [
      'Jusqu’à 5 véhicules suivis simultanément',
      'Calculateur de marge nette par véhicule',
      'Préparation manuelle des fiches Cerfa 15776*02',
      'Accès Cloud découverte sur navigateur',
    ],
    ctaLabel: 'Démarrer gratuitement',
    actionType: 'cloud_demo',
  },
  {
    id: 'pro_cloud',
    name: 'Pro Cloud (Abonnement mensuel)',
    subtitle: 'La solution complète en ligne pour négociants auto et garages indépendants.',
    priceDisplay: '39 € / mois',
    billingNote: 'Tarif indicatif · Sans engagement, ajustable avant lancement',
    featured: true,
    features: [
      'Parc véhicules illimité et gestion multi-statuts',
      'Auto-remplissage PDF Cerfa 15776*02 et factures',
      'Module fournisseurs, achats et analytique P&L',
      'Exports comptables et synchronisation multi-appareils',
    ],
    ctaLabel: 'Essayer la version Cloud',
    actionType: 'cloud_demo',
  },
  {
    id: 'licence_pc',
    name: 'Licence PC Locale (Installation ordinateur)',
    subtitle: 'Installation autonome sur votre poste avec conservation stricte sur disque dur.',
    priceDisplay: 'Tarif à définir',
    billingNote: 'Licence poste local · Paiement unique ou annuel sur devis',
    features: [
      '100 % hors-ligne, aucune donnée envoyée dans le cloud',
      'Base chiffrée stockée exclusivement sur votre disque dur',
      'Mises à jour applicatives en 1 clic incluses',
      'Tous modules : parc, fiscalité France, Cerfa et facturation',
    ],
    ctaLabel: 'Demander une licence PC',
    actionType: 'local_contact',
  },
];
