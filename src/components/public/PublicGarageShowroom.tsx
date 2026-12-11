import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRightLeft,
  CarFront,
  CheckCircle2,
  ChevronDown,
  Clock,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  PublicGarageProfile,
  PublicVehicleListing,
  RepriseCondition,
  ReprisePreferredContact,
  RepriseRequest,
} from '../../types/garage';
import {
  fetchPublicGarageBySlug,
  fetchPublicListingsForGarage,
  submitRepriseRequest,
} from '../../services/publicShowroomService';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildModelFilterOptions,
  buildRepriseGarageNotificationMailtoUrl,
  buildWazeNavigationUrl,
  filterPublicListings,
  formatPublicGarageFullAddress,
  getPublicListingId,
  getReprisePreferredContactLabel,
  isGarageRepriseEnabled,
  normalizeWhatsappHref,
  pruneSelectedModelsForBrandChange,
  PublicListingSortOrder,
  REPRISE_CONDITION_OPTIONS,
  REPRISE_FUEL_OPTIONS,
  REPRISE_PREFERRED_CONTACT_OPTIONS,
  REPRISE_TRANSMISSION_OPTIONS,
  RepriseValidationErrors,
  sortPublicListings,
  validateRepriseRequestInput,
} from '../../utils/publicShowroomUtils';
import { normalizeFrenchText } from '../../utils/geoUtils';

interface PublicGarageShowroomProps {
  slug: string;
  onSelectVehicle: (listing: PublicVehicleListing) => void;
  onNavigateMarketplace: () => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
}

type ActiveShowroomPopoverKey =
  | 'brand'
  | 'model'
  | 'price'
  | 'year'
  | 'fuel'
  | 'transmission';

interface CheckboxFacetOption {
  value: string;
  label: string;
  count: number;
}

function buildGarageFacetOptions(values: (string | undefined)[]): CheckboxFacetOption[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const raw of values) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    const norm = trimmed.toLowerCase();
    const existing = counts.get(norm);
    if (existing) {
      existing.count += 1;
      if (/^[A-Z]/.test(trimmed) && !/^[A-Z]/.test(existing.label)) {
        existing.label = trimmed;
      }
    } else {
      const formatted =
        trimmed.charAt(0) === trimmed.charAt(0).toLowerCase()
          ? trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
          : trimmed;
      counts.set(norm, { label: formatted, count: 1 });
    }
  }
  return Array.from(counts.entries())
    .map(([value, entry]) => ({ value, label: entry.label, count: entry.count }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }));
}

export const PublicGarageShowroom: React.FC<PublicGarageShowroomProps> = ({
  slug,
  onSelectVehicle,
  onNavigateMarketplace,
}) => {
  const [loading, setLoading] = useState(true);
  const [garage, setGarage] = useState<PublicGarageProfile | null>(null);
  const [listings, setListings] = useState<PublicVehicleListing[]>([]);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});
  const [bannerLoadError, setBannerLoadError] = useState(false);

  // Single active popover across the filter bar
  const [activePopover, setActivePopover] = useState<ActiveShowroomPopoverKey | null>(null);

  // Confirmed filter states
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minYear, setMinYear] = useState('');
  const [maxYear, setMaxYear] = useState('');
  const [selectedFuels, setSelectedFuels] = useState<string[]>([]);
  const [selectedTransmissions, setSelectedTransmissions] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<PublicListingSortOrder>('newest');

  // Draft states for whichever popover is currently open
  const [draftBrands, setDraftBrands] = useState<string[]>([]);
  const [brandSearch, setBrandSearch] = useState('');
  const [draftModels, setDraftModels] = useState<string[]>([]);
  const [modelSearch, setModelSearch] = useState('');
  const [draftMinPrice, setDraftMinPrice] = useState('');
  const [draftMaxPrice, setDraftMaxPrice] = useState('');
  const [draftMinYear, setDraftMinYear] = useState('');
  const [draftMaxYear, setDraftMaxYear] = useState('');
  const [draftFuels, setDraftFuels] = useState<string[]>([]);
  const [draftTransmissions, setDraftTransmissions] = useState<string[]>([]);

  const filterBarRef = useRef<HTMLElement | null>(null);
  const brandSearchInputRef = useRef<HTMLInputElement | null>(null);
  const modelSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Reprise (trade-in valuation) form state
  const [repriseForm, setRepriseForm] = useState<{
    licensePlate: string;
    brand: string;
    model: string;
    year: string;
    mileage: string;
    fuelType: string;
    transmission: string;
    condition: RepriseCondition;
    notes: string;
    clientName: string;
    clientPhone: string;
    clientEmail: string;
    preferredContact: ReprisePreferredContact;
  }>({
    licensePlate: '',
    brand: '',
    model: '',
    year: '',
    mileage: '',
    fuelType: 'Diesel',
    transmission: 'Manuelle',
    condition: 'bon',
    notes: '',
    clientName: '',
    clientPhone: '',
    clientEmail: '',
    preferredContact: 'phone',
  });
  const [repriseErrors, setRepriseErrors] = useState<RepriseValidationErrors>({});
  const [isSubmittingReprise, setIsSubmittingReprise] = useState(false);
  const [repriseSubmitError, setRepriseSubmitError] = useState<string | null>(null);
  const [submittedReprise, setSubmittedReprise] = useState<RepriseRequest | null>(null);
  const [submittedRepriseMailto, setSubmittedRepriseMailto] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const [g, items] = await Promise.all([
        fetchPublicGarageBySlug(slug),
        fetchPublicListingsForGarage(slug),
      ]);
      if (cancelled) return;
      setGarage(g);
      setListings(items);
      setLoading(false);
    };
    void load();

    const onLocalUpdate = () => {
      void load();
    };
    window.addEventListener('autogarage_public_showroom_updated', onLocalUpdate);
    return () => {
      cancelled = true;
      window.removeEventListener('autogarage_public_showroom_updated', onLocalUpdate);
    };
  }, [slug]);

  // Reset filter state when switching garage slug
  useEffect(() => {
    setSelectedBrands([]);
    setDraftBrands([]);
    setBrandSearch('');
    setSelectedModels([]);
    setDraftModels([]);
    setModelSearch('');
    setMinPrice('');
    setMaxPrice('');
    setDraftMinPrice('');
    setDraftMaxPrice('');
    setMinYear('');
    setMaxYear('');
    setDraftMinYear('');
    setDraftMaxYear('');
    setSelectedFuels([]);
    setDraftFuels([]);
    setSelectedTransmissions([]);
    setDraftTransmissions([]);
    setSortBy('newest');
    setActivePopover(null);
    setBannerLoadError(false);
    setRepriseErrors({});
    setRepriseSubmitError(null);
    setSubmittedReprise(null);
    setSubmittedRepriseMailto(null);
  }, [slug]);

  // Click outside closes any open popover without touching confirmed filters
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        filterBarRef.current &&
        !filterBarRef.current.contains(event.target as Node)
      ) {
        setActivePopover(null);
        setBrandSearch('');
        setModelSearch('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const brandOptions = useMemo(
    () => buildGarageFacetOptions(listings.map((l) => l.brand)),
    [listings]
  );
  const modelCatalog = useMemo(
    () => buildModelFilterOptions(listings, selectedBrands),
    [listings, selectedBrands]
  );
  const fuelOptions = useMemo(
    () => buildGarageFacetOptions(listings.map((l) => l.fuelType)),
    [listings]
  );
  const transmissionOptions = useMemo(
    () => buildGarageFacetOptions(listings.map((l) => l.transmission)),
    [listings]
  );

  const filteredBrandOptions = useMemo(() => {
    const q = normalizeFrenchText(brandSearch);
    if (!q) return brandOptions;
    return brandOptions.filter((b) => normalizeFrenchText(b.label).includes(q));
  }, [brandOptions, brandSearch]);

  const filteredModelOptions = useMemo(() => {
    const q = normalizeFrenchText(modelSearch);
    if (!q) return modelCatalog;
    return modelCatalog.filter(
      (m) =>
        normalizeFrenchText(m.displayLabel).includes(q) ||
        normalizeFrenchText(m.modelLabel).includes(q) ||
        normalizeFrenchText(m.brandLabel).includes(q)
    );
  }, [modelCatalog, modelSearch]);

  const togglePopover = (key: ActiveShowroomPopoverKey) => {
    if (activePopover === key) {
      setActivePopover(null);
      return;
    }

    if (key === 'brand') {
      setDraftBrands(selectedBrands);
      setBrandSearch('');
      window.setTimeout(() => brandSearchInputRef.current?.focus(), 0);
    } else if (key === 'model') {
      setDraftModels(selectedModels);
      setModelSearch('');
      window.setTimeout(() => modelSearchInputRef.current?.focus(), 0);
    } else if (key === 'price') {
      setDraftMinPrice(minPrice);
      setDraftMaxPrice(maxPrice);
    } else if (key === 'year') {
      setDraftMinYear(minYear);
      setDraftMaxYear(maxYear);
    } else if (key === 'fuel') {
      setDraftFuels(selectedFuels);
    } else if (key === 'transmission') {
      setDraftTransmissions(selectedTransmissions);
    }

    setActivePopover(key);
  };

  const visibleListings = useMemo(() => {
    const parsedMinPrice = minPrice.trim() !== '' ? Number(minPrice) : null;
    const parsedMaxPrice = maxPrice.trim() !== '' ? Number(maxPrice) : null;
    const parsedMinYear = minYear.trim() !== '' ? Number(minYear) : null;
    const parsedMaxYear = maxYear.trim() !== '' ? Number(maxYear) : null;

    const filtered = filterPublicListings(listings, {
      brands: selectedBrands,
      models: selectedModels,
      fuelTypes: selectedFuels,
      transmissions: selectedTransmissions,
      minPrice:
        parsedMinPrice !== null && Number.isFinite(parsedMinPrice) && parsedMinPrice > 0
          ? parsedMinPrice
          : null,
      maxPrice:
        parsedMaxPrice !== null && Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0
          ? parsedMaxPrice
          : null,
      minYear:
        parsedMinYear !== null && Number.isFinite(parsedMinYear) && parsedMinYear > 1900
          ? parsedMinYear
          : null,
      maxYear:
        parsedMaxYear !== null && Number.isFinite(parsedMaxYear) && parsedMaxYear > 1900
          ? parsedMaxYear
          : null,
    });
    return sortPublicListings(filtered, sortBy);
  }, [
    listings,
    selectedBrands,
    selectedModels,
    minPrice,
    maxPrice,
    minYear,
    maxYear,
    selectedFuels,
    selectedTransmissions,
    sortBy,
  ]);

  // Live count shown on "Valider (N)" using active popover's draft + all other confirmed filters
  const draftMatchingCount = useMemo(() => {
    const effBrands = activePopover === 'brand' ? draftBrands : selectedBrands;
    const effModels =
      activePopover === 'model'
        ? draftModels
        : activePopover === 'brand'
          ? pruneSelectedModelsForBrandChange(selectedModels, selectedBrands, draftBrands)
          : selectedModels;
    const effMinPrice = activePopover === 'price' ? draftMinPrice : minPrice;
    const effMaxPrice = activePopover === 'price' ? draftMaxPrice : maxPrice;
    const effMinYear = activePopover === 'year' ? draftMinYear : minYear;
    const effMaxYear = activePopover === 'year' ? draftMaxYear : maxYear;
    const effFuels = activePopover === 'fuel' ? draftFuels : selectedFuels;
    const effTx = activePopover === 'transmission' ? draftTransmissions : selectedTransmissions;

    const parsedMinPrice = effMinPrice.trim() !== '' ? Number(effMinPrice) : null;
    const parsedMaxPrice = effMaxPrice.trim() !== '' ? Number(effMaxPrice) : null;
    const parsedMinYear = effMinYear.trim() !== '' ? Number(effMinYear) : null;
    const parsedMaxYear = effMaxYear.trim() !== '' ? Number(effMaxYear) : null;

    return filterPublicListings(listings, {
      brands: effBrands,
      models: effModels,
      fuelTypes: effFuels,
      transmissions: effTx,
      minPrice:
        parsedMinPrice !== null && Number.isFinite(parsedMinPrice) && parsedMinPrice > 0
          ? parsedMinPrice
          : null,
      maxPrice:
        parsedMaxPrice !== null && Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0
          ? parsedMaxPrice
          : null,
      minYear:
        parsedMinYear !== null && Number.isFinite(parsedMinYear) && parsedMinYear > 1900
          ? parsedMinYear
          : null,
      maxYear:
        parsedMaxYear !== null && Number.isFinite(parsedMaxYear) && parsedMaxYear > 1900
          ? parsedMaxYear
          : null,
    }).length;
  }, [
    listings,
    activePopover,
    draftBrands,
    selectedBrands,
    draftModels,
    selectedModels,
    draftMinPrice,
    minPrice,
    draftMaxPrice,
    maxPrice,
    draftMinYear,
    minYear,
    draftMaxYear,
    maxYear,
    draftFuels,
    selectedFuels,
    draftTransmissions,
    selectedTransmissions,
  ]);

  const hasActiveFilters = Boolean(
    selectedBrands.length > 0 ||
      selectedModels.length > 0 ||
      minPrice ||
      maxPrice ||
      minYear ||
      maxYear ||
      selectedFuels.length > 0 ||
      selectedTransmissions.length > 0
  );

  const resetAllFilters = () => {
    setSelectedBrands([]);
    setDraftBrands([]);
    setBrandSearch('');
    setSelectedModels([]);
    setDraftModels([]);
    setModelSearch('');
    setMinPrice('');
    setMaxPrice('');
    setDraftMinPrice('');
    setDraftMaxPrice('');
    setMinYear('');
    setMaxYear('');
    setDraftMinYear('');
    setDraftMaxYear('');
    setSelectedFuels([]);
    setDraftFuels([]);
    setSelectedTransmissions([]);
    setDraftTransmissions([]);
    setSortBy('newest');
    setActivePopover(null);
  };

  // Pill labels
  const brandPillLabel = useMemo(() => {
    if (selectedBrands.length === 0) return 'Marque';
    const labels = selectedBrands.map(
      (val) => brandOptions.find((b) => b.value === val)?.label || val
    );
    if (labels.length === 1) return labels[0];
    const joined = labels.join(', ');
    if (labels.length === 2 && joined.length <= 22) return joined;
    return `${labels.length} marques`;
  }, [selectedBrands, brandOptions]);

  const modelPillLabel = useMemo(() => {
    if (selectedModels.length === 0) return 'Modèle';
    const labels = selectedModels.map(
      (key) => modelCatalog.find((m) => m.key === key)?.displayLabel || key.split('::')[1] || key
    );
    if (labels.length === 1) return labels[0];
    const joined = labels.join(', ');
    if (labels.length === 2 && joined.length <= 22) return joined;
    return `${labels.length} modèles`;
  }, [selectedModels, modelCatalog]);

  const pricePillLabel = useMemo(() => {
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;
    if (min && max) return `${min.toLocaleString('fr-FR')} - ${max.toLocaleString('fr-FR')} €`;
    if (min) return `Dès ${min.toLocaleString('fr-FR')} €`;
    if (max) return `Jusqu'à ${max.toLocaleString('fr-FR')} €`;
    return 'Prix';
  }, [minPrice, maxPrice]);

  const yearPillLabel = useMemo(() => {
    if (minYear && maxYear) return `${minYear} - ${maxYear}`;
    if (minYear) return `Dès ${minYear}`;
    if (maxYear) return `Jusqu'à ${maxYear}`;
    return 'Année';
  }, [minYear, maxYear]);

  const fuelPillLabel = useMemo(() => {
    if (selectedFuels.length === 0) return 'Énergie';
    if (selectedFuels.length === 1) {
      return fuelOptions.find((f) => f.value === selectedFuels[0])?.label || selectedFuels[0];
    }
    return `${selectedFuels.length} énergies`;
  }, [selectedFuels, fuelOptions]);

  const transmissionPillLabel = useMemo(() => {
    if (selectedTransmissions.length === 0) return 'Boîte';
    if (selectedTransmissions.length === 1) {
      return (
        transmissionOptions.find((t) => t.value === selectedTransmissions[0])?.label ||
        selectedTransmissions[0]
      );
    }
    return `${selectedTransmissions.length} boîtes`;
  }, [selectedTransmissions, transmissionOptions]);

  const toggleSelection = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const pillClasses = (isActive: boolean, isOpen: boolean) => {
    if (isActive) {
      return 'h-9 px-3.5 rounded-full border border-[#0f172a] bg-[#0f172a] text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap';
    }
    if (isOpen) {
      return 'h-9 px-3.5 rounded-full border border-[#0f172a] bg-slate-50 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap';
    }
    return 'h-9 px-3.5 rounded-full border border-slate-200 bg-white text-slate-800 text-xs sm:text-sm font-medium hover:border-slate-400 hover:bg-slate-50 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap';
  };

  const accentColor = garage?.accentColor || '#1E3A5F';
  const whatsappHref = normalizeWhatsappHref(garage?.whatsapp);
  const fullAddress = formatPublicGarageFullAddress(garage);
  const mapsDirectionsUrl = buildGoogleMapsDirectionsUrl(fullAddress, {
    lat: garage?.lat,
    lng: garage?.lng,
  });
  const mapsEmbedUrl = buildGoogleMapsEmbedUrl(fullAddress, {
    lat: garage?.lat,
    lng: garage?.lng,
  });
  const wazeUrl = buildWazeNavigationUrl(fullAddress, {
    lat: garage?.lat,
    lng: garage?.lng,
  });
  const garageServices = garage?.services || [];
  const hasAboutSection = Boolean(
    garage?.aboutText || garageServices.length > 0 || garage?.description
  );
  const showRepriseSection = isGarageRepriseEnabled(garage);
  const heroSubtitle = (garage?.tagline || garage?.description || '').trim();
  const showHeroBannerImg = Boolean(garage?.bannerImageUrl && !bannerLoadError);

  const scrollToSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleRepriseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!garage || isSubmittingReprise) return;

    const validationErrors = validateRepriseRequestInput(repriseForm);
    if (Object.keys(validationErrors).length > 0) {
      setRepriseErrors(validationErrors);
      setRepriseSubmitError(
        validationErrors.clientEmail && repriseForm.preferredContact === 'email' && !repriseForm.clientEmail.trim()
          ? 'Veuillez renseigner votre adresse email pour être recontacté par email.'
          : 'Veuillez vérifier les champs obligatoires marqués en rouge.'
      );
      return;
    }

    setRepriseErrors({});
    setRepriseSubmitError(null);
    setIsSubmittingReprise(true);

    try {
      const saved = await submitRepriseRequest({
        garage,
        input: repriseForm,
      });
      setSubmittedReprise(saved);

      const mailtoUrl = buildRepriseGarageNotificationMailtoUrl(garage.email, saved);
      setSubmittedRepriseMailto(mailtoUrl);
      if (mailtoUrl) {
        try {
          const anchor = document.createElement('a');
          anchor.href = mailtoUrl;
          anchor.style.display = 'none';
          document.body.appendChild(anchor);
          anchor.click();
          document.body.removeChild(anchor);
        } catch {
          // ignore if client environment blocks protocol dispatch
        }
      }

      setRepriseForm({
        licensePlate: '',
        brand: '',
        model: '',
        year: '',
        mileage: '',
        fuelType: 'Diesel',
        transmission: 'Manuelle',
        condition: 'bon',
        notes: '',
        clientName: '',
        clientPhone: '',
        clientEmail: '',
        preferredContact: 'phone',
      });
    } catch {
      setRepriseSubmitError(
        'Une erreur est survenue lors de l’envoi de votre demande. Veuillez réessayer.'
      );
    } finally {
      setIsSubmittingReprise(false);
    }
  };

  return (
    <div
      data-testid="public-garage-showroom-page"
      className="public-storefront-root min-h-screen bg-stone-50 text-slate-900 flex flex-col"
    >
      {/* Official Dealership Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          {/* Brand Logo + Title */}
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="flex items-center gap-2.5 min-w-0 shrink"
          >
            {garage?.logoUrl ? (
              <img
                src={garage.logoUrl}
                alt={garage.title}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-lg object-contain border border-stone-200 bg-white shrink-0"
              />
            ) : (
              <div
                style={{ backgroundColor: accentColor }}
                className="w-9 h-9 rounded-lg text-white flex items-center justify-center shrink-0"
              >
                <CarFront className="w-4 h-4" />
              </div>
            )}
            <span className="font-bold text-sm sm:text-base tracking-tight text-slate-950 truncate">
              {garage?.title || slug}
            </span>
          </a>

          {/* Center Anchor Navigation */}
          {!loading && garage?.enabled && (
            <nav
              aria-label="Navigation du site"
              className="hidden md:flex items-center gap-6 shrink-0"
            >
              <a
                href="#nos-vehicules"
                data-testid="showroom-nav-vehicles"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('nos-vehicules');
                }}
                className="text-sm font-semibold text-slate-700 hover:text-slate-950 transition whitespace-nowrap"
              >
                Nos véhicules
              </a>
              {showRepriseSection && (
                <a
                  href="#reprise"
                  data-testid="showroom-nav-reprise"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('reprise');
                  }}
                  className="text-sm font-semibold text-slate-700 hover:text-slate-950 transition whitespace-nowrap"
                >
                  Reprise
                </a>
              )}
              {hasAboutSection && (
                <a
                  href="#a-propos"
                  data-testid="showroom-nav-about"
                  onClick={(e) => {
                    e.preventDefault();
                    scrollToSection('a-propos');
                  }}
                  className="text-sm font-semibold text-slate-700 hover:text-slate-950 transition whitespace-nowrap"
                >
                  À propos
                </a>
              )}
              <a
                href="#contact-acces"
                data-testid="showroom-nav-contact"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('contact-acces');
                }}
                className="text-sm font-semibold text-slate-700 hover:text-slate-950 transition whitespace-nowrap"
              >
                Contact &amp; Accès
              </a>
            </nav>
          )}

          {/* Right Direct Call / WhatsApp Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {garage?.phone && (
              <a
                href={`tel:${garage.phone.replace(/\s+/g, '')}`}
                data-testid="showroom-header-call-btn"
                style={{ backgroundColor: accentColor }}
                className="h-9 px-3 sm:px-3.5 rounded-xl text-xs sm:text-sm font-bold text-white inline-flex items-center gap-1.5 hover:opacity-90 transition whitespace-nowrap shrink-0"
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span>Appeler</span>
              </a>
            )}
            {whatsappHref && (
              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="showroom-header-whatsapp-btn"
                className="h-9 px-3 sm:px-3.5 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1.5 transition whitespace-nowrap shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">WhatsApp</span>
              </a>
            )}
          </div>
        </div>

        {/* Mobile Anchor Navigation */}
        {!loading && garage?.enabled && (
          <nav
            aria-label="Navigation mobile du site"
            className="md:hidden border-t border-stone-100 px-4 py-1.5 flex items-center gap-5 overflow-x-auto text-xs font-semibold text-slate-600"
          >
            <a
              href="#nos-vehicules"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('nos-vehicules');
              }}
              className="whitespace-nowrap hover:text-slate-950 py-1"
            >
              Nos véhicules
            </a>
            {showRepriseSection && (
              <a
                href="#reprise"
                data-testid="showroom-mobile-nav-reprise"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('reprise');
                }}
                className="whitespace-nowrap hover:text-slate-950 py-1"
              >
                Reprise
              </a>
            )}
            {hasAboutSection && (
              <a
                href="#a-propos"
                onClick={(e) => {
                  e.preventDefault();
                  scrollToSection('a-propos');
                }}
                className="whitespace-nowrap hover:text-slate-950 py-1"
              >
                À propos
              </a>
            )}
            <a
              href="#contact-acces"
              onClick={(e) => {
                e.preventDefault();
                scrollToSection('contact-acces');
              }}
              className="whitespace-nowrap hover:text-slate-950 py-1"
            >
              Contact &amp; Accès
            </a>
          </nav>
        )}
      </header>

      {loading ? (
        <main className="flex-1 flex flex-col items-center justify-center py-20 px-4">
          <Loader2 className="w-7 h-7 animate-spin text-slate-600 mb-2.5" />
          <p className="text-sm text-slate-500">Chargement du site...</p>
        </main>
      ) : !garage || !garage.enabled ? (
        <main
          data-testid="showroom-unavailable-state"
          className="flex-1 flex items-center justify-center px-4 py-16"
        >
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-6 sm:p-7 text-center shadow-xs space-y-3.5">
            <div className="w-11 h-11 rounded-xl bg-stone-100 text-slate-500 flex items-center justify-center mx-auto">
              <CarFront className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">
              Site indisponible ou introuvable
            </h1>
            <p className="text-sm text-slate-600">
              Ce garage n’a pas encore activé son site public ou l’adresse est incorrecte.
            </p>
            <button
              type="button"
              onClick={onNavigateMarketplace}
              className="w-full h-10 px-4 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-sm font-bold transition cursor-pointer"
            >
              Explorer tout le catalogue
            </button>
          </div>
        </main>
      ) : (
        <main id="top" className="flex-1 w-full">
          {/* Full-width Official Dealership Hero Banner */}
          <section
            data-testid="showroom-hero-banner"
            style={
              !showHeroBannerImg
                ? {
                    background: `linear-gradient(135deg, #0f172a 0%, ${accentColor} 100%)`,
                  }
                : undefined
            }
            className="relative overflow-hidden bg-slate-950 text-white border-b border-slate-900"
          >
            {showHeroBannerImg && (
              <>
                <img
                  src={garage.bannerImageUrl}
                  alt={garage.title}
                  referrerPolicy="no-referrer"
                  onError={() => setBannerLoadError(true)}
                  className="absolute inset-0 w-full h-full object-cover object-center"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-slate-950/92 via-slate-950/78 to-slate-950/50" />
              </>
            )}

            <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-14 lg:py-16">
              <div className="max-w-3xl space-y-4">
                <div className="flex flex-wrap items-center gap-2.5 text-xs font-semibold text-slate-200">
                  {garage.siret && (
                    <span
                      data-testid="showroom-verified-badge"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200"
                    >
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                      <span>Professionnel vérifié</span>
                    </span>
                  )}
                  {(garage.city || garage.postalCode) && (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-slate-100">
                      <MapPin className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                      <span>{[garage.postalCode, garage.city].filter(Boolean).join(' ')}</span>
                    </span>
                  )}
                  <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-slate-100 tabular-nums">
                    {listings.length} {listings.length > 1 ? 'véhicules disponibles' : 'véhicule disponible'}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                  {garage.title}
                </h1>

                {heroSubtitle && (
                  <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-2xl">
                    {heroSubtitle}
                  </p>
                )}

                {garageServices.length > 0 && (
                  <div
                    data-testid="showroom-hero-services"
                    className="flex flex-wrap items-center gap-2 pt-1"
                  >
                    {garageServices.map((serviceLabel) => (
                      <span
                        key={serviceLabel}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/15 text-xs font-medium text-white/95"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                        <span>{serviceLabel}</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => scrollToSection('nos-vehicules')}
                    className="h-10 px-5 rounded-xl bg-white text-slate-950 hover:bg-stone-100 text-sm font-bold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer shadow-sm"
                  >
                    <CarFront className="w-4 h-4" />
                    <span className="tabular-nums">
                      Voir nos véhicules ({listings.length})
                    </span>
                  </button>
                  {showRepriseSection && (
                    <button
                      type="button"
                      data-testid="showroom-hero-reprise-btn"
                      onClick={() => scrollToSection('reprise')}
                      className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                      <span>Estimer ma reprise</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => scrollToSection('contact-acces')}
                    className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Horaires &amp; accès</span>
                  </button>
                </div>
              </div>
            </div>
          </section>

          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-12">
            {/* Section 1: Nos véhicules + Unified Filter Bar */}
            <section id="nos-vehicules" className="scroll-mt-20 space-y-5">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                    Nos véhicules d’occasion
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Sélection disponible immédiatement en concession
                  </p>
                </div>
              </div>

              {/* Unified Popover Pill Filter Bar */}
              <div
                ref={filterBarRef as React.RefObject<HTMLDivElement>}
                className="relative bg-white border border-slate-200 rounded-2xl p-3 sm:p-3.5 shadow-xs space-y-2.5"
              >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* 1. MARQUE */}
                <div className="lg:relative">
                  <button
                    type="button"
                    data-testid="showroom-filter-brand-btn"
                    aria-expanded={activePopover === 'brand'}
                    onClick={() => togglePopover('brand')}
                    className={pillClasses(selectedBrands.length > 0, activePopover === 'brand')}
                  >
                    <span>{brandPillLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        activePopover === 'brand' ? 'rotate-180' : ''
                      } ${selectedBrands.length > 0 ? 'text-white/80' : 'text-slate-400'}`}
                    />
                  </button>

                  {activePopover === 'brand' && (
                    <div
                      data-testid="showroom-brand-popover"
                      className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[400px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                    >
                      <h3 className="text-sm font-bold text-slate-900 mb-3">Marque</h3>

                      <div className="relative mb-3">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={brandSearchInputRef}
                          type="text"
                          data-testid="showroom-brand-search-input"
                          value={brandSearch}
                          onChange={(e) => setBrandSearch(e.target.value)}
                          placeholder="Rechercher une marque"
                          className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
                        />
                        {brandSearch && (
                          <button
                            type="button"
                            aria-label="Effacer la recherche de marque"
                            onClick={() => setBrandSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="max-h-60 overflow-y-auto pr-1">
                        {filteredBrandOptions.length === 0 ? (
                          <p className="text-xs text-slate-500 py-2">Aucune marque disponible.</p>
                        ) : (
                          <div className="grid grid-cols-2 gap-1.5">
                            {filteredBrandOptions.map((b) => {
                              const checked = draftBrands.includes(b.value);
                              return (
                                <label
                                  key={b.value}
                                  data-testid={`showroom-brand-option-${b.value}`}
                                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setDraftBrands((prev) => toggleSelection(prev, b.value))
                                    }
                                    className="w-4 h-4 rounded accent-[#0f172a] cursor-pointer shrink-0"
                                  />
                                  <span className="truncate font-medium">
                                    {b.label}{' '}
                                    <span className="text-slate-400 tabular-nums">({b.count})</span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          data-testid="showroom-popover-clear-btn"
                          onClick={() => {
                            setSelectedModels((prev) =>
                              pruneSelectedModelsForBrandChange(prev, selectedBrands, [])
                            );
                            setSelectedBrands([]);
                            setDraftBrands([]);
                            setBrandSearch('');
                            setActivePopover(null);
                          }}
                          className="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        >
                          Effacer
                        </button>
                        <button
                          type="button"
                          data-testid="showroom-popover-validate-btn"
                          onClick={() => {
                            setSelectedModels((prev) =>
                              pruneSelectedModelsForBrandChange(prev, selectedBrands, draftBrands)
                            );
                            setSelectedBrands(draftBrands);
                            setBrandSearch('');
                            setActivePopover(null);
                          }}
                          className="flex-1 h-9 px-4 rounded-xl bg-[#0f172a] text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                        >
                          Valider ({draftMatchingCount})
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. MODÈLE (linked to Marque) */}
                <div className="lg:relative">
                  <button
                    type="button"
                    data-testid="showroom-filter-model-btn"
                    aria-expanded={activePopover === 'model'}
                    onClick={() => togglePopover('model')}
                    className={pillClasses(selectedModels.length > 0, activePopover === 'model')}
                  >
                    <span className="truncate max-w-[180px]">{modelPillLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform shrink-0 ${
                        activePopover === 'model' ? 'rotate-180' : ''
                      } ${selectedModels.length > 0 ? 'text-white/80' : 'text-slate-400'}`}
                    />
                  </button>

                  {activePopover === 'model' && (
                    <div
                      data-testid="showroom-model-popover"
                      className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[400px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                    >
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <h3 className="text-sm font-bold text-slate-900">Modèle</h3>
                        {selectedBrands.length > 0 && (
                          <span className="text-[11px] font-medium text-slate-400 truncate">
                            Filtré par marque
                          </span>
                        )}
                      </div>

                      <div className="relative mb-3">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          ref={modelSearchInputRef}
                          type="text"
                          data-testid="showroom-model-search-input"
                          value={modelSearch}
                          onChange={(e) => setModelSearch(e.target.value)}
                          placeholder="Rechercher un modèle"
                          className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
                        />
                        {modelSearch && (
                          <button
                            type="button"
                            aria-label="Effacer la recherche de modèle"
                            onClick={() => setModelSearch('')}
                            className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="max-h-60 overflow-y-auto pr-1">
                        {filteredModelOptions.length === 0 ? (
                          <p className="text-xs text-slate-500 py-2">
                            Aucun modèle trouvé.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 gap-1.5">
                            {filteredModelOptions.map((m) => {
                              const checked = draftModels.includes(m.key);
                              return (
                                <label
                                  key={m.key}
                                  data-testid={`showroom-model-option-${m.key}`}
                                  className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800"
                                >
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setDraftModels((prev) => toggleSelection(prev, m.key))
                                    }
                                    className="w-4 h-4 rounded accent-[#0f172a] cursor-pointer shrink-0"
                                  />
                                  <span className="truncate font-medium">
                                    {m.displayLabel}{' '}
                                    <span className="text-slate-400 tabular-nums">({m.count})</span>
                                  </span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          data-testid="showroom-popover-clear-btn"
                          onClick={() => {
                            setSelectedModels([]);
                            setDraftModels([]);
                            setModelSearch('');
                            setActivePopover(null);
                          }}
                          className="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        >
                          Effacer
                        </button>
                        <button
                          type="button"
                          data-testid="showroom-popover-validate-btn"
                          onClick={() => {
                            setSelectedModels(draftModels);
                            setModelSearch('');
                            setActivePopover(null);
                          }}
                          className="flex-1 h-9 px-4 rounded-xl bg-[#0f172a] text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                        >
                          Valider ({draftMatchingCount})
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 3. PRIX */}
                <div className="lg:relative">
                  <button
                    type="button"
                    data-testid="showroom-filter-price-btn"
                    aria-expanded={activePopover === 'price'}
                    onClick={() => togglePopover('price')}
                    className={pillClasses(Boolean(minPrice || maxPrice), activePopover === 'price')}
                  >
                    <span className="tabular-nums">{pricePillLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        activePopover === 'price' ? 'rotate-180' : ''
                      } ${minPrice || maxPrice ? 'text-white/80' : 'text-slate-400'}`}
                    />
                  </button>

                  {activePopover === 'price' && (
                    <div
                      data-testid="showroom-price-popover"
                      className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[340px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                    >
                      <h3 className="text-sm font-bold text-slate-900 mb-3">Prix</h3>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label
                            htmlFor="showroom-min-price-input"
                            className="block text-[11px] font-semibold text-slate-500 mb-1"
                          >
                            Min €
                          </label>
                          <input
                            id="showroom-min-price-input"
                            data-testid="showroom-min-price-input"
                            type="number"
                            min={0}
                            value={draftMinPrice}
                            onChange={(e) => setDraftMinPrice(e.target.value)}
                            placeholder="Min €"
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="showroom-max-price-input"
                            className="block text-[11px] font-semibold text-slate-500 mb-1"
                          >
                            Max €
                          </label>
                          <input
                            id="showroom-max-price-input"
                            data-testid="showroom-max-price-input"
                            type="number"
                            min={0}
                            value={draftMaxPrice}
                            onChange={(e) => setDraftMaxPrice(e.target.value)}
                            placeholder="Max €"
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                          />
                        </div>
                      </div>

                      <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          data-testid="showroom-popover-clear-btn"
                          onClick={() => {
                            setMinPrice('');
                            setMaxPrice('');
                            setDraftMinPrice('');
                            setDraftMaxPrice('');
                            setActivePopover(null);
                          }}
                          className="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        >
                          Effacer
                        </button>
                        <button
                          type="button"
                          data-testid="showroom-popover-validate-btn"
                          onClick={() => {
                            setMinPrice(draftMinPrice);
                            setMaxPrice(draftMaxPrice);
                            setActivePopover(null);
                          }}
                          className="flex-1 h-9 px-4 rounded-xl bg-[#0f172a] text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                        >
                          Valider ({draftMatchingCount})
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 4. ANNÉE */}
                <div className="lg:relative">
                  <button
                    type="button"
                    data-testid="showroom-filter-year-btn"
                    aria-expanded={activePopover === 'year'}
                    onClick={() => togglePopover('year')}
                    className={pillClasses(Boolean(minYear || maxYear), activePopover === 'year')}
                  >
                    <span className="tabular-nums">{yearPillLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        activePopover === 'year' ? 'rotate-180' : ''
                      } ${minYear || maxYear ? 'text-white/80' : 'text-slate-400'}`}
                    />
                  </button>

                  {activePopover === 'year' && (
                    <div
                      data-testid="showroom-year-popover"
                      className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[340px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                    >
                      <h3 className="text-sm font-bold text-slate-900 mb-3">Année</h3>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label
                            htmlFor="showroom-min-year-input"
                            className="block text-[11px] font-semibold text-slate-500 mb-1"
                          >
                            Année min
                          </label>
                          <input
                            id="showroom-min-year-input"
                            data-testid="showroom-min-year-input"
                            type="number"
                            min={1980}
                            max={2035}
                            value={draftMinYear}
                            onChange={(e) => setDraftMinYear(e.target.value)}
                            placeholder="ex. 2018"
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="showroom-max-year-input"
                            className="block text-[11px] font-semibold text-slate-500 mb-1"
                          >
                            Année max
                          </label>
                          <input
                            id="showroom-max-year-input"
                            data-testid="showroom-max-year-input"
                            type="number"
                            min={1980}
                            max={2035}
                            value={draftMaxYear}
                            onChange={(e) => setDraftMaxYear(e.target.value)}
                            placeholder="ex. 2026"
                            className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                          />
                        </div>
                      </div>

                      <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          data-testid="showroom-popover-clear-btn"
                          onClick={() => {
                            setMinYear('');
                            setMaxYear('');
                            setDraftMinYear('');
                            setDraftMaxYear('');
                            setActivePopover(null);
                          }}
                          className="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        >
                          Effacer
                        </button>
                        <button
                          type="button"
                          data-testid="showroom-popover-validate-btn"
                          onClick={() => {
                            setMinYear(draftMinYear);
                            setMaxYear(draftMaxYear);
                            setActivePopover(null);
                          }}
                          className="flex-1 h-9 px-4 rounded-xl bg-[#0f172a] text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                        >
                          Valider ({draftMatchingCount})
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 5. ÉNERGIE */}
                <div className="lg:relative">
                  <button
                    type="button"
                    data-testid="showroom-filter-fuel-btn"
                    aria-expanded={activePopover === 'fuel'}
                    onClick={() => togglePopover('fuel')}
                    className={pillClasses(selectedFuels.length > 0, activePopover === 'fuel')}
                  >
                    <span>{fuelPillLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        activePopover === 'fuel' ? 'rotate-180' : ''
                      } ${selectedFuels.length > 0 ? 'text-white/80' : 'text-slate-400'}`}
                    />
                  </button>

                  {activePopover === 'fuel' && (
                    <div
                      data-testid="showroom-fuel-popover"
                      className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[320px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                    >
                      <h3 className="text-sm font-bold text-slate-900 mb-3">Énergie</h3>

                      <div className="max-h-56 overflow-y-auto space-y-1">
                        {fuelOptions.length === 0 ? (
                          <p className="text-xs text-slate-500">Aucune énergie disponible.</p>
                        ) : (
                          fuelOptions.map((opt) => {
                            const checked = draftFuels.includes(opt.value);
                            return (
                              <label
                                key={opt.value}
                                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setDraftFuels((prev) => toggleSelection(prev, opt.value))
                                    }
                                    className="w-4 h-4 rounded accent-[#0f172a] cursor-pointer shrink-0"
                                  />
                                  <span className="font-medium truncate">{opt.label}</span>
                                </span>
                                <span className="text-slate-400 tabular-nums shrink-0">
                                  ({opt.count})
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>

                      <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          data-testid="showroom-popover-clear-btn"
                          onClick={() => {
                            setSelectedFuels([]);
                            setDraftFuels([]);
                            setActivePopover(null);
                          }}
                          className="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        >
                          Effacer
                        </button>
                        <button
                          type="button"
                          data-testid="showroom-popover-validate-btn"
                          onClick={() => {
                            setSelectedFuels(draftFuels);
                            setActivePopover(null);
                          }}
                          className="flex-1 h-9 px-4 rounded-xl bg-[#0f172a] text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                        >
                          Valider ({draftMatchingCount})
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* 6. BOÎTE */}
                <div className="lg:relative">
                  <button
                    type="button"
                    data-testid="showroom-filter-transmission-btn"
                    aria-expanded={activePopover === 'transmission'}
                    onClick={() => togglePopover('transmission')}
                    className={pillClasses(
                      selectedTransmissions.length > 0,
                      activePopover === 'transmission'
                    )}
                  >
                    <span>{transmissionPillLabel}</span>
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform ${
                        activePopover === 'transmission' ? 'rotate-180' : ''
                      } ${selectedTransmissions.length > 0 ? 'text-white/80' : 'text-slate-400'}`}
                    />
                  </button>

                  {activePopover === 'transmission' && (
                    <div
                      data-testid="showroom-transmission-popover"
                      className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[320px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                    >
                      <h3 className="text-sm font-bold text-slate-900 mb-3">Boîte de vitesse</h3>

                      <div className="max-h-56 overflow-y-auto space-y-1">
                        {transmissionOptions.length === 0 ? (
                          <p className="text-xs text-slate-500">Aucune boîte disponible.</p>
                        ) : (
                          transmissionOptions.map((opt) => {
                            const checked = draftTransmissions.includes(opt.value);
                            return (
                              <label
                                key={opt.value}
                                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800"
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setDraftTransmissions((prev) =>
                                        toggleSelection(prev, opt.value)
                                      )
                                    }
                                    className="w-4 h-4 rounded accent-[#0f172a] cursor-pointer shrink-0"
                                  />
                                  <span className="font-medium truncate">{opt.label}</span>
                                </span>
                                <span className="text-slate-400 tabular-nums shrink-0">
                                  ({opt.count})
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>

                      <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
                        <button
                          type="button"
                          data-testid="showroom-popover-clear-btn"
                          onClick={() => {
                            setSelectedTransmissions([]);
                            setDraftTransmissions([]);
                            setActivePopover(null);
                          }}
                          className="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                        >
                          Effacer
                        </button>
                        <button
                          type="button"
                          data-testid="showroom-popover-validate-btn"
                          onClick={() => {
                            setSelectedTransmissions(draftTransmissions);
                            setActivePopover(null);
                          }}
                          className="flex-1 h-9 px-4 rounded-xl bg-[#0f172a] text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                        >
                          Valider ({draftMatchingCount})
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Sort selector */}
              <div className="flex items-center gap-2 ml-auto">
                <label htmlFor="showroom-sort-select" className="text-xs text-slate-500 whitespace-nowrap">
                  Trier :
                </label>
                <select
                  id="showroom-sort-select"
                  data-testid="showroom-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
                  className="h-9 px-3.5 rounded-full border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-800 hover:border-slate-400 focus:outline-none cursor-pointer"
                >
                  <option value="newest">Plus récents</option>
                  <option value="price_asc">Prix croissant</option>
                  <option value="price_desc">Prix décroissant</option>
                  <option value="mileage_asc">Kilométrage croissant</option>
                  <option value="year_desc">Année récente</option>
                </select>
              </div>
            </div>

              <div className="flex items-center justify-between text-xs text-slate-500 pt-0.5">
                <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 tabular-nums">
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {visibleListings.length} {visibleListings.length > 1 ? 'résultats' : 'résultat'}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    data-testid="showroom-reset-filters-btn"
                    onClick={resetAllFilters}
                    className="font-semibold text-slate-700 hover:text-slate-950 underline cursor-pointer"
                  >
                    Réinitialiser les filtres
                  </button>
                )}
              </div>
              </div>

              {/* Uniform Vehicle Grid */}
              {visibleListings.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-1.5">
                  <p className="text-sm font-bold text-slate-900">
                    Aucun véhicule ne correspond à vos critères
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Essayez d’élargir votre recherche ou contactez directement le garage.
                  </p>
                </div>
              ) : (
                <div
                  data-testid="showroom-vehicles-grid"
                  className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
                >
                  {visibleListings.map((item) => {
                    const listingId = getPublicListingId(item);
                    const thumb = item.photos?.[0];
                    const isBroken = !thumb || failedCards[listingId];
                    const specsSummary = [
                      item.year,
                      `${(item.mileage ?? 0).toLocaleString('fr-FR')} km`,
                      item.fuelType,
                      item.transmission,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    return (
                      <article
                        key={listingId}
                        data-testid={`showroom-vehicle-card-${listingId}`}
                        onClick={() => onSelectVehicle(item)}
                        className="group bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md hover:border-stone-300 transition flex flex-col cursor-pointer"
                      >
                        <div className="relative aspect-[4/3] w-full bg-stone-100 overflow-hidden">
                          {!isBroken ? (
                            <img
                              src={thumb}
                              alt={`${item.brand} ${item.model}`}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setFailedCards((prev) => ({ ...prev, [listingId]: true }))
                              }
                              className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
                              <CarFront className="w-10 h-10 stroke-[1.5]" />
                              <span className="text-xs font-medium text-slate-500">
                                {item.brand} {item.model}
                              </span>
                            </div>
                          )}
                        </div>

                        <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2.5">
                              <h3 className="text-base font-bold text-slate-900 leading-snug">
                                {item.brand} {item.model}
                              </h3>
                              <span className="text-base font-extrabold text-slate-950 tabular-nums shrink-0">
                                {(item.sellingPrice ?? 0) > 0
                                  ? `${item.sellingPrice.toLocaleString('fr-FR')} €`
                                  : '—'}
                              </span>
                            </div>

                            {item.commercialDesignation && (
                              <p className="text-xs font-medium text-slate-600 truncate">
                                {item.commercialDesignation}
                              </p>
                            )}

                            <p className="text-xs text-slate-500 tabular-nums pt-0.5">
                              {specsSummary}
                            </p>
                          </div>

                          <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2 text-xs font-bold">
                            <span style={{ color: accentColor }}>
                              Voir la fiche →
                            </span>
                            {Boolean(item.powerHp && item.powerHp > 0) && (
                              <span className="text-slate-400 font-medium tabular-nums">
                                {item.powerHp} ch
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Section 2: Reprise de votre véhicule — Estimation gratuite */}
            {showRepriseSection && (
              <section
                id="reprise"
                data-testid="showroom-reprise-section"
                className="scroll-mt-20 bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                  {/* Left Column: Dealership Reprise Value Proposition */}
                  <div className="lg:col-span-4 space-y-4">
                    <div
                      style={{ backgroundColor: `${accentColor}14`, color: accentColor }}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                      <span>Service Reprise &amp; Rachat</span>
                    </div>

                    <div className="space-y-2">
                      <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                        Reprise de votre véhicule — Estimation gratuite
                      </h2>
                      <p className="text-sm text-slate-600 leading-relaxed">
                        Vous souhaitez vendre votre voiture actuelle ou l’utiliser comme apport pour un véhicule de notre parc ? Recevez une offre personnalisée de {garage.title}.
                      </p>
                    </div>

                    <ul className="space-y-2.5 pt-2 border-t border-stone-100 text-xs sm:text-sm text-slate-700">
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2
                          style={{ color: accentColor }}
                          className="w-4 h-4 shrink-0 mt-0.5"
                        />
                        <span>Réponse rapide avec première estimation sous 24h ouvrées</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2
                          style={{ color: accentColor }}
                          className="w-4 h-4 shrink-0 mt-0.5"
                        />
                        <span>Reprise possible avec ou sans achat d’un nouveau véhicule</span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <CheckCircle2
                          style={{ color: accentColor }}
                          className="w-4 h-4 shrink-0 mt-0.5"
                        />
                        <span>Paiement sécurisé et formalités administratives prises en charge</span>
                      </li>
                    </ul>
                  </div>

                  {/* Right Column: Estimation Form or Confirmation */}
                  <div className="lg:col-span-8">
                    {submittedReprise ? (
                      <div
                        data-testid="showroom-reprise-success"
                        className="rounded-2xl bg-emerald-50/80 border border-emerald-200 p-6 space-y-4"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                            <CheckCircle2 className="w-5 h-5" />
                          </div>
                          <div className="space-y-1.5">
                            <h3 className="text-base font-bold text-slate-950">
                              Demande enregistrée
                            </h3>
                            <p className="text-sm text-slate-700 leading-relaxed">
                              Votre demande de reprise a bien été envoyée à{' '}
                              <strong className="text-slate-950">{garage.title}</strong>. Notre équipe vous recontactera rapidement par{' '}
                              <strong className="text-slate-950">
                                {getReprisePreferredContactLabel(submittedReprise.preferredContact)}
                              </strong>{' '}
                              avec une estimation.
                            </p>
                            <p className="text-xs text-slate-500 tabular-nums">
                              Véhicule concerné : {submittedReprise.brand} {submittedReprise.model} ({submittedReprise.year} · {submittedReprise.mileage.toLocaleString('fr-FR')} km)
                              {submittedReprise.licensePlate ? ` · ${submittedReprise.licensePlate}` : ''}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 pt-2">
                          <button
                            type="button"
                            data-testid="showroom-reprise-reset-btn"
                            onClick={() => {
                              setSubmittedReprise(null);
                              setSubmittedRepriseMailto(null);
                            }}
                            className="h-9 px-4 rounded-xl bg-white border border-stone-300 hover:bg-stone-50 text-xs font-bold text-slate-900 transition cursor-pointer"
                          >
                            Faire une nouvelle estimation
                          </button>
                          {submittedRepriseMailto && (
                            <a
                              href={submittedRepriseMailto}
                              data-testid="showroom-reprise-mailto-link"
                              className="h-9 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                            >
                              <Mail className="w-3.5 h-3.5" />
                              <span>Envoyer aussi via votre messagerie</span>
                            </a>
                          )}
                        </div>
                      </div>
                    ) : (
                      <form
                        onSubmit={handleRepriseSubmit}
                        noValidate
                        data-testid="showroom-reprise-form"
                        className="rounded-2xl bg-stone-50/70 border border-stone-200 p-4 sm:p-6 space-y-5"
                      >
                        {/* Group 1: Vehicle Details */}
                        <div className="space-y-3">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-stone-200 pb-1.5">
                            Informations sur votre véhicule
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label
                                htmlFor="reprise-plate"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Immatriculation <span className="text-slate-400 font-normal">(optionnel)</span>
                              </label>
                              <input
                                id="reprise-plate"
                                data-testid="reprise-plate-input"
                                type="text"
                                value={repriseForm.licensePlate}
                                onChange={(e) =>
                                  setRepriseForm((prev) => ({
                                    ...prev,
                                    licensePlate: e.target.value.toUpperCase(),
                                  }))
                                }
                                placeholder="AA-123-BB"
                                className="w-full h-10 px-3 rounded-xl bg-white border border-stone-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900 uppercase"
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="reprise-brand"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Marque *
                              </label>
                              <input
                                id="reprise-brand"
                                data-testid="reprise-brand-input"
                                type="text"
                                required
                                value={repriseForm.brand}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({ ...prev, brand: e.target.value }));
                                  setRepriseErrors((prev) => ({ ...prev, brand: false }));
                                }}
                                placeholder="Ex. Peugeot"
                                className={`w-full h-10 px-3 rounded-xl bg-white border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 ${
                                  repriseErrors.brand
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-stone-300 focus:border-slate-900'
                                }`}
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="reprise-model"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Modèle *
                              </label>
                              <input
                                id="reprise-model"
                                data-testid="reprise-model-input"
                                type="text"
                                required
                                value={repriseForm.model}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({ ...prev, model: e.target.value }));
                                  setRepriseErrors((prev) => ({ ...prev, model: false }));
                                }}
                                placeholder="Ex. 3008"
                                className={`w-full h-10 px-3 rounded-xl bg-white border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 ${
                                  repriseErrors.model
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-stone-300 focus:border-slate-900'
                                }`}
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                              <label
                                htmlFor="reprise-year"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Année *
                              </label>
                              <input
                                id="reprise-year"
                                data-testid="reprise-year-input"
                                type="number"
                                min={1950}
                                max={new Date().getFullYear() + 1}
                                required
                                value={repriseForm.year}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({ ...prev, year: e.target.value }));
                                  setRepriseErrors((prev) => ({ ...prev, year: false }));
                                }}
                                placeholder="2020"
                                className={`w-full h-10 px-3 rounded-xl bg-white border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 tabular-nums ${
                                  repriseErrors.year
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-stone-300 focus:border-slate-900'
                                }`}
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="reprise-mileage"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Kilométrage (km) *
                              </label>
                              <input
                                id="reprise-mileage"
                                data-testid="reprise-mileage-input"
                                type="number"
                                min={0}
                                required
                                value={repriseForm.mileage}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({ ...prev, mileage: e.target.value }));
                                  setRepriseErrors((prev) => ({ ...prev, mileage: false }));
                                }}
                                placeholder="65000"
                                className={`w-full h-10 px-3 rounded-xl bg-white border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 tabular-nums ${
                                  repriseErrors.mileage
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-stone-300 focus:border-slate-900'
                                }`}
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="reprise-fuel"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Énergie *
                              </label>
                              <select
                                id="reprise-fuel"
                                data-testid="reprise-fuel-select"
                                value={repriseForm.fuelType}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({ ...prev, fuelType: e.target.value }));
                                  setRepriseErrors((prev) => ({ ...prev, fuelType: false }));
                                }}
                                className="w-full h-10 px-3 rounded-xl bg-white border border-stone-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                              >
                                {REPRISE_FUEL_OPTIONS.map((fuel) => (
                                  <option key={fuel} value={fuel}>
                                    {fuel}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor="reprise-transmission"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Boîte de vitesses *
                              </label>
                              <select
                                id="reprise-transmission"
                                data-testid="reprise-transmission-select"
                                value={repriseForm.transmission}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({
                                    ...prev,
                                    transmission: e.target.value,
                                  }));
                                  setRepriseErrors((prev) => ({ ...prev, transmission: false }));
                                }}
                                className="w-full h-10 px-3 rounded-xl bg-white border border-stone-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                              >
                                {REPRISE_TRANSMISSION_OPTIONS.map((tx) => (
                                  <option key={tx} value={tx}>
                                    {tx}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label
                                htmlFor="reprise-condition"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                État général *
                              </label>
                              <select
                                id="reprise-condition"
                                data-testid="reprise-condition-select"
                                value={repriseForm.condition}
                                onChange={(e) =>
                                  setRepriseForm((prev) => ({
                                    ...prev,
                                    condition: e.target.value as RepriseCondition,
                                  }))
                                }
                                className="w-full h-10 px-3 rounded-xl bg-white border border-stone-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                              >
                                {REPRISE_CONDITION_OPTIONS.map((opt) => (
                                  <option key={opt.value} value={opt.value}>
                                    {opt.label}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-2">
                              <label
                                htmlFor="reprise-notes"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Commentaire / Options / Défauts éventuels
                              </label>
                              <textarea
                                id="reprise-notes"
                                data-testid="reprise-notes-input"
                                rows={2}
                                value={repriseForm.notes}
                                onChange={(e) =>
                                  setRepriseForm((prev) => ({ ...prev, notes: e.target.value }))
                                }
                                placeholder="Finition, équipements, entretien suivi, rayures éventuelles..."
                                className="w-full px-3 py-2 rounded-xl bg-white border border-stone-300 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-900"
                              />
                            </div>
                          </div>
                        </div>

                        {/* Group 2: Client Contacts */}
                        <div className="space-y-3">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 border-b border-stone-200 pb-1.5">
                            Vos coordonnées
                          </p>

                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                              <label
                                htmlFor="reprise-client-name"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Nom complet *
                              </label>
                              <input
                                id="reprise-client-name"
                                data-testid="reprise-client-name-input"
                                type="text"
                                required
                                value={repriseForm.clientName}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({
                                    ...prev,
                                    clientName: e.target.value,
                                  }));
                                  setRepriseErrors((prev) => ({ ...prev, clientName: false }));
                                }}
                                placeholder="Jean Dupont"
                                className={`w-full h-10 px-3 rounded-xl bg-white border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 ${
                                  repriseErrors.clientName
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-stone-300 focus:border-slate-900'
                                }`}
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="reprise-client-phone"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Téléphone *
                              </label>
                              <input
                                id="reprise-client-phone"
                                data-testid="reprise-client-phone-input"
                                type="tel"
                                required
                                value={repriseForm.clientPhone}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({
                                    ...prev,
                                    clientPhone: e.target.value,
                                  }));
                                  setRepriseErrors((prev) => ({ ...prev, clientPhone: false }));
                                }}
                                placeholder="06 12 34 56 78"
                                className={`w-full h-10 px-3 rounded-xl bg-white border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 tabular-nums ${
                                  repriseErrors.clientPhone
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-stone-300 focus:border-slate-900'
                                }`}
                              />
                            </div>

                            <div>
                              <label
                                htmlFor="reprise-client-email"
                                className="block text-xs font-semibold text-slate-700 mb-1"
                              >
                                Email {repriseForm.preferredContact === 'email' ? '*' : ''}
                              </label>
                              <input
                                id="reprise-client-email"
                                data-testid="reprise-client-email-input"
                                type="email"
                                value={repriseForm.clientEmail}
                                onChange={(e) => {
                                  setRepriseForm((prev) => ({
                                    ...prev,
                                    clientEmail: e.target.value,
                                  }));
                                  setRepriseErrors((prev) => ({ ...prev, clientEmail: false }));
                                }}
                                placeholder="jean.dupont@exemple.fr"
                                className={`w-full h-10 px-3 rounded-xl bg-white border text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 ${
                                  repriseErrors.clientEmail
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-stone-300 focus:border-slate-900'
                                }`}
                              />
                            </div>
                          </div>

                          <div>
                            <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                              Moyen de contact souhaité *
                            </span>
                            <div className="grid grid-cols-3 gap-2">
                              {REPRISE_PREFERRED_CONTACT_OPTIONS.map((opt) => {
                                const selected = repriseForm.preferredContact === opt.value;
                                return (
                                  <label
                                    key={opt.value}
                                    data-testid={`reprise-contact-${opt.value}`}
                                    className={`h-10 px-3 rounded-xl border text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer transition ${
                                      selected
                                        ? 'border-slate-900 bg-slate-900 text-white'
                                        : 'border-stone-300 bg-white text-slate-700 hover:border-slate-500'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      name="reprise-preferred-contact"
                                      value={opt.value}
                                      checked={selected}
                                      onChange={() => {
                                        setRepriseForm((prev) => ({
                                          ...prev,
                                          preferredContact: opt.value,
                                        }));
                                        setRepriseErrors((prev) => ({
                                          ...prev,
                                          clientEmail: false,
                                        }));
                                      }}
                                      className="sr-only"
                                    />
                                    <span>{opt.label}</span>
                                  </label>
                                );
                              })}
                            </div>
                          </div>
                        </div>

                        {repriseSubmitError && (
                          <div
                            data-testid="showroom-reprise-error"
                            className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700"
                          >
                            {repriseSubmitError}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <p className="text-[11px] text-slate-500">
                            Estimation gratuite et sans engagement. Champs * obligatoires.
                          </p>
                          <button
                            type="submit"
                            data-testid="reprise-submit-btn"
                            disabled={isSubmittingReprise}
                            style={{ backgroundColor: accentColor }}
                            className="h-10 px-6 rounded-xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 hover:opacity-90 transition cursor-pointer disabled:opacity-60 whitespace-nowrap"
                          >
                            {isSubmittingReprise && <Loader2 className="w-4 h-4 animate-spin" />}
                            <span>
                              {isSubmittingReprise
                                ? 'Envoi en cours...'
                                : 'Envoyer ma demande d’estimation'}
                            </span>
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </section>
            )}

            {/* Section 3: À propos */}
            {hasAboutSection && (
              <section
                id="a-propos"
                data-testid="showroom-about-section"
                className="scroll-mt-20 bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs"
              >
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
                  <div className={`${garageServices.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'} space-y-3.5`}>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                        À propos de {garage.title}
                      </h2>
                      {garage.siret && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold">
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Professionnel vérifié</span>
                        </span>
                      )}
                    </div>

                    {(garage.aboutText || garage.description) && (
                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed whitespace-pre-line">
                        {garage.aboutText || garage.description}
                      </p>
                    )}

                    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 border-t border-stone-100 text-xs text-slate-500">
                      {garage.city && (
                        <span>
                          Implantation : <strong className="text-slate-800">{[garage.postalCode, garage.city].filter(Boolean).join(' ')}</strong>
                        </span>
                      )}
                      {garage.siret && (
                        <span className="tabular-nums">
                          SIRET : <strong className="text-slate-800">{garage.siret}</strong>
                        </span>
                      )}
                      <span className="tabular-nums">
                        Stock actif : <strong className="text-slate-800">{listings.length} {listings.length > 1 ? 'véhicules' : 'véhicule'}</strong>
                      </span>
                    </div>
                  </div>

                  {garageServices.length > 0 && (
                    <div className="lg:col-span-5 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Nos engagements &amp; services
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                        {garageServices.map((serviceLabel) => (
                          <div
                            key={serviceLabel}
                            className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200/80 text-sm font-semibold text-slate-800"
                          >
                            <CheckCircle2
                              style={{ color: accentColor }}
                              className="w-4 h-4 shrink-0"
                            />
                            <span>{serviceLabel}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Section 3: Contact, horaires & accès */}
            <section
              id="contact-acces"
              data-testid="showroom-contact-section"
              className="scroll-mt-20 space-y-4"
            >
              <div>
                <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                  Contact, horaires &amp; accès
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Rendez-nous visite ou planifiez votre itinéraire vers la concession
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                {/* Left Column: Address, Hours, Contacts, Maps & Waze Buttons */}
                <div className="lg:col-span-5 bg-white border border-stone-200 rounded-2xl p-6 shadow-xs flex flex-col justify-between gap-6">
                  <div className="space-y-4">
                    {fullAddress && (
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-stone-100 text-slate-700 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Adresse
                          </p>
                          <p className="text-sm font-semibold text-slate-900 mt-0.5">
                            {garage.streetAddress && (
                              <span className="block">{garage.streetAddress}</span>
                            )}
                            <span>
                              {[garage.postalCode, garage.city].filter(Boolean).join(' ')}
                            </span>
                          </p>
                        </div>
                      </div>
                    )}

                    {garage.openingHours && (
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-stone-100 text-slate-700 flex items-center justify-center shrink-0">
                          <Clock className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Horaires d’ouverture
                          </p>
                          <p className="text-sm font-medium text-slate-800 mt-0.5 whitespace-pre-line">
                            {garage.openingHours}
                          </p>
                        </div>
                      </div>
                    )}

                    {(garage.phone || whatsappHref || garage.email) && (
                      <div className="flex items-start gap-3">
                        <div className="w-9 h-9 rounded-xl bg-stone-100 text-slate-700 flex items-center justify-center shrink-0">
                          <Phone className="w-4 h-4" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                            Coordonnées directes
                          </p>
                          {garage.phone && (
                            <a
                              href={`tel:${garage.phone.replace(/\s+/g, '')}`}
                              className="block text-sm font-bold text-slate-900 hover:underline tabular-nums"
                            >
                              {garage.phone}
                            </a>
                          )}
                          {garage.email && (
                            <a
                              href={`mailto:${garage.email}`}
                              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-950 hover:underline break-all"
                            >
                              <Mail className="w-3.5 h-3.5 shrink-0" />
                              <span>{garage.email}</span>
                            </a>
                          )}
                          {whatsappHref && (
                            <div className="pt-0.5">
                              <a
                                href={whatsappHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                <span>Écrire sur WhatsApp</span>
                              </a>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Navigation CTA Buttons */}
                  {(mapsDirectionsUrl || wazeUrl) && (
                    <div className="pt-4 border-t border-stone-100 flex flex-wrap gap-2.5">
                      {mapsDirectionsUrl && (
                        <a
                          href={mapsDirectionsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="showroom-google-maps-btn"
                          style={{ backgroundColor: accentColor }}
                          className="flex-1 min-w-[175px] h-10 px-4 rounded-xl text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-2 hover:opacity-90 transition whitespace-nowrap"
                        >
                          <Navigation className="w-4 h-4 shrink-0" />
                          <span>Itinéraire Google Maps</span>
                        </a>
                      )}
                      {wazeUrl && (
                        <a
                          href={wazeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          data-testid="showroom-waze-btn"
                          className="flex-1 min-w-[155px] h-10 px-4 rounded-xl text-xs sm:text-sm font-bold bg-sky-50 hover:bg-sky-100 text-sky-900 border border-sky-200 inline-flex items-center justify-center gap-2 transition whitespace-nowrap"
                        >
                          <ExternalLink className="w-4 h-4 shrink-0" />
                          <span>Ouvrir dans Waze</span>
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {/* Right Column: Embedded Google Map */}
                <div className="lg:col-span-7">
                  {mapsEmbedUrl ? (
                    <div className="h-full min-h-[320px] rounded-2xl overflow-hidden border border-stone-200 bg-stone-100 shadow-xs">
                      <iframe
                        title={`Carte d'accès — ${garage.title}`}
                        data-testid="showroom-google-map-iframe"
                        src={mapsEmbedUrl}
                        referrerPolicy="no-referrer-when-downgrade"
                        className="w-full h-full min-h-[320px] border-0"
                      />
                    </div>
                  ) : (
                    <div className="h-full min-h-[320px] rounded-2xl border border-stone-200 bg-white flex flex-col items-center justify-center p-6 text-center text-slate-500 gap-2">
                      <MapPin className="w-8 h-8 text-slate-300" />
                      <p className="text-sm font-semibold text-slate-700">
                        Localisation disponible prochainement
                      </p>
                      <p className="text-xs text-slate-500 max-w-xs">
                        Contactez le garage par téléphone pour convenir d’un rendez-vous.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </section>
          </div>
        </main>
      )}

      {/* Official Solid Dark Footer */}
      <footer
        data-testid="showroom-footer"
        className="bg-slate-950 text-slate-300 border-t border-slate-900 mt-auto"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2.5">
                {garage?.logoUrl ? (
                  <img
                    src={garage.logoUrl}
                    alt={garage.title}
                    referrerPolicy="no-referrer"
                    className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shrink-0"
                  />
                ) : (
                  <div
                    style={{ backgroundColor: accentColor }}
                    className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0"
                  >
                    <CarFront className="w-4 h-4" />
                  </div>
                )}
                <span className="font-bold text-base text-white">
                  {garage?.title || slug}
                </span>
              </div>
              {heroSubtitle && (
                <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                  {heroSubtitle}
                </p>
              )}
              {garage?.siret && (
                <p className="text-xs text-slate-400 tabular-nums">
                  SIRET : {garage.siret}
                </p>
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Navigation
              </h3>
              <ul className="space-y-1.5 text-sm">
                <li>
                  <a
                    href="#nos-vehicules"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('nos-vehicules');
                    }}
                    className="text-slate-300 hover:text-white transition"
                  >
                    Nos véhicules
                  </a>
                </li>
                {showRepriseSection && (
                  <li>
                    <a
                      href="#reprise"
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToSection('reprise');
                      }}
                      className="text-slate-300 hover:text-white transition"
                    >
                      Reprise
                    </a>
                  </li>
                )}
                {hasAboutSection && (
                  <li>
                    <a
                      href="#a-propos"
                      onClick={(e) => {
                        e.preventDefault();
                        scrollToSection('a-propos');
                      }}
                      className="text-slate-300 hover:text-white transition"
                    >
                      À propos
                    </a>
                  </li>
                )}
                <li>
                  <a
                    href="#contact-acces"
                    onClick={(e) => {
                      e.preventDefault();
                      scrollToSection('contact-acces');
                    }}
                    className="text-slate-300 hover:text-white transition"
                  >
                    Contact &amp; Accès
                  </a>
                </li>
              </ul>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Contact &amp; Horaires
              </h3>
              <div className="space-y-1.5 text-xs text-slate-300">
                {fullAddress && <p>{fullAddress}</p>}
                {garage?.openingHours && (
                  <p className="text-slate-400">{garage.openingHours}</p>
                )}
                {garage?.phone && (
                  <p>
                    <a
                      href={`tel:${garage.phone.replace(/\s+/g, '')}`}
                      className="hover:text-white transition tabular-nums"
                    >
                      {garage.phone}
                    </a>
                  </p>
                )}
                {garage?.email && (
                  <p>
                    <a
                      href={`mailto:${garage.email}`}
                      className="hover:text-white transition"
                    >
                      {garage.email}
                    </a>
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="pt-5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-400">
            <span>
              © {new Date().getFullYear()} {garage?.title || slug} · Tous droits réservés
            </span>
            <button
              type="button"
              data-testid="showroom-footer-catalogue-link"
              onClick={onNavigateMarketplace}
              className="text-slate-400 hover:text-white transition cursor-pointer"
            >
              Découvrir tout le catalogue →
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
