import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CarFront,
  ChevronDown,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { PublicGarageProfile, PublicVehicleListing } from '../../types/garage';
import {
  fetchPublicGarageBySlug,
  fetchPublicListingsForGarage,
} from '../../services/publicShowroomService';
import {
  buildModelFilterOptions,
  buildPublicReprisePath,
  countActiveMarketplaceFilters,
  filterPublicListings,
  getPublicListingId,
  pruneSelectedModelsForBrandChange,
  PublicListingSortOrder,
  sortPublicListings,
} from '../../utils/publicShowroomUtils';
import { normalizeFrenchText } from '../../utils/geoUtils';
import {
  PublicGarageFooter,
  PublicGarageHeader,
  PublicGarageVehicleCard,
  PublicGarageVehicleListCard,
} from './PublicGarageChrome';
import {
  MobileMarketplaceFiltersSheet,
  MobileMarketplaceFilterValues,
} from './MobileMarketplaceFiltersSheet';
import { StorefrontCheckbox } from './StorefrontCheckbox';

interface PublicGarageVehiclesPageProps {
  slug: string;
  onSelectVehicle: (listing: PublicVehicleListing) => void;
  onNavigateHome: () => void;
  onNavigateReprise?: () => void;
  onNavigateContact?: () => void;
  onNavigateMarketplace: () => void;
}

type ActiveVehiclePopoverKey =
  | 'brand'
  | 'model'
  | 'price'
  | 'year'
  | 'fuel'
  | 'transmission'
  | 'mileage';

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

function parsePositiveBound(raw: string, minimumExclusive = 0): number | null {
  if (raw.trim() === '') return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > minimumExclusive ? parsed : null;
}

type CatalogViewMode = 'list' | 'grid';
const CATALOG_VIEW_MODE_STORAGE_KEY = 'autogarage_public_catalog_view_mode';

function readInitialCatalogViewMode(): CatalogViewMode {
  if (typeof window === 'undefined') return 'list';
  try {
    const stored = window.localStorage.getItem(CATALOG_VIEW_MODE_STORAGE_KEY);
    return stored === 'grid' || stored === 'list' ? stored : 'list';
  } catch {
    return 'list';
  }
}

export const PublicGarageVehiclesPage: React.FC<PublicGarageVehiclesPageProps> = ({
  slug,
  onSelectVehicle,
  onNavigateHome,
  onNavigateReprise,
  onNavigateContact,
  onNavigateMarketplace,
}) => {
  const [loading, setLoading] = useState(true);
  const [garage, setGarage] = useState<PublicGarageProfile | null>(null);
  const [listings, setListings] = useState<PublicVehicleListing[]>([]);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});
  const [viewMode, setViewMode] = useState<CatalogViewMode>(readInitialCatalogViewMode);

  const handleChangeViewMode = (mode: CatalogViewMode) => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(CATALOG_VIEW_MODE_STORAGE_KEY, mode);
      } catch {
        // ignore storage restrictions
      }
    }
  };

  // Single active popover across the filter bar
  const [activePopover, setActivePopover] = useState<ActiveVehiclePopoverKey | null>(null);

  // Confirmed filters
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minYear, setMinYear] = useState('');
  const [maxYear, setMaxYear] = useState('');
  const [selectedFuels, setSelectedFuels] = useState<string[]>([]);
  const [selectedTransmissions, setSelectedTransmissions] = useState<string[]>([]);
  const [minMileage, setMinMileage] = useState('');
  const [maxMileage, setMaxMileage] = useState('');
  const [sortBy, setSortBy] = useState<PublicListingSortOrder>('newest');
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  // Draft values for the open popover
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
  const [draftMinMileage, setDraftMinMileage] = useState('');
  const [draftMaxMileage, setDraftMaxMileage] = useState('');

  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const brandSearchInputRef = useRef<HTMLInputElement | null>(null);
  const modelSearchInputRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    if (!garage?.title) return;
    const previousTitle = document.title;
    document.title = `Nos véhicules d’occasion — ${garage.title}`;
    return () => {
      document.title = previousTitle;
    };
  }, [garage?.title]);

  // Reset filters when switching garage slug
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
    setMinMileage('');
    setMaxMileage('');
    setDraftMinMileage('');
    setDraftMaxMileage('');
    setSortBy('newest');
    setActivePopover(null);
    setIsMobileFiltersOpen(false);
    setFailedCards({});
  }, [slug]);

  // Close open popover on outside click or Escape key without overwriting confirmed values
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (filterBarRef.current && !filterBarRef.current.contains(event.target as Node)) {
        setActivePopover(null);
        setBrandSearch('');
        setModelSearch('');
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActivePopover(null);
        setBrandSearch('');
        setModelSearch('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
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

  const togglePopover = (key: ActiveVehiclePopoverKey) => {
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
    } else if (key === 'mileage') {
      setDraftMinMileage(minMileage);
      setDraftMaxMileage(maxMileage);
    }

    setActivePopover(key);
  };

  const visibleListings = useMemo(() => {
    const filtered = filterPublicListings(listings, {
      brands: selectedBrands,
      models: selectedModels,
      fuelTypes: selectedFuels,
      transmissions: selectedTransmissions,
      minPrice: parsePositiveBound(minPrice, 0),
      maxPrice: parsePositiveBound(maxPrice, 0),
      minYear: parsePositiveBound(minYear, 1900),
      maxYear: parsePositiveBound(maxYear, 1900),
      minMileage: parsePositiveBound(minMileage, 0),
      maxMileage: parsePositiveBound(maxMileage, 0),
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
    minMileage,
    maxMileage,
    sortBy,
  ]);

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
    const effMinMileage = activePopover === 'mileage' ? draftMinMileage : minMileage;
    const effMaxMileage = activePopover === 'mileage' ? draftMaxMileage : maxMileage;

    return filterPublicListings(listings, {
      brands: effBrands,
      models: effModels,
      fuelTypes: effFuels,
      transmissions: effTx,
      minPrice: parsePositiveBound(effMinPrice, 0),
      maxPrice: parsePositiveBound(effMaxPrice, 0),
      minYear: parsePositiveBound(effMinYear, 1900),
      maxYear: parsePositiveBound(effMaxYear, 1900),
      minMileage: parsePositiveBound(effMinMileage, 0),
      maxMileage: parsePositiveBound(effMaxMileage, 0),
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
    draftMinMileage,
    minMileage,
    draftMaxMileage,
    maxMileage,
  ]);

  const hasActiveFilters = Boolean(
    selectedBrands.length > 0 ||
      selectedModels.length > 0 ||
      minPrice ||
      maxPrice ||
      minYear ||
      maxYear ||
      selectedFuels.length > 0 ||
      selectedTransmissions.length > 0 ||
      minMileage ||
      maxMileage
  );

  const activeFilterCount = useMemo(
    () =>
      countActiveMarketplaceFilters({
        brandsCount: selectedBrands.length,
        modelsCount: selectedModels.length,
        minPrice,
        maxPrice,
        minYear,
        maxYear,
        minMileage,
        maxMileage,
        fuelsCount: selectedFuels.length,
        transmissionsCount: selectedTransmissions.length,
      }),
    [
      selectedBrands.length,
      selectedModels.length,
      minPrice,
      maxPrice,
      minYear,
      maxYear,
      minMileage,
      maxMileage,
      selectedFuels.length,
      selectedTransmissions.length,
    ]
  );

  const mobileConfirmedValues: MobileMarketplaceFilterValues = useMemo(
    () => ({
      brands: selectedBrands,
      models: selectedModels,
      location: null,
      radiusKm: 0,
      minPrice,
      maxPrice,
      minYear,
      maxYear,
      minMileage,
      maxMileage,
      fuels: selectedFuels,
      transmissions: selectedTransmissions,
    }),
    [
      selectedBrands,
      selectedModels,
      minPrice,
      maxPrice,
      minYear,
      maxYear,
      minMileage,
      maxMileage,
      selectedFuels,
      selectedTransmissions,
    ]
  );

  const handleApplyMobileFilters = (next: MobileMarketplaceFilterValues) => {
    setSelectedBrands(next.brands);
    setSelectedModels(next.models);
    setMinPrice(next.minPrice);
    setMaxPrice(next.maxPrice);
    setMinYear(next.minYear);
    setMaxYear(next.maxYear);
    setMinMileage(next.minMileage ?? '');
    setMaxMileage(next.maxMileage ?? '');
    setSelectedFuels(next.fuels);
    setSelectedTransmissions(next.transmissions);
  };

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
    setMinMileage('');
    setMaxMileage('');
    setDraftMinMileage('');
    setDraftMaxMileage('');
    setSortBy('newest');
    setActivePopover(null);
  };

  const brandTriggerLabel = useMemo(() => {
    if (selectedBrands.length === 0) return 'Marque';
    const labels = selectedBrands.map(
      (val) => brandOptions.find((b) => b.value === val)?.label || val
    );
    if (labels.length === 1) return labels[0];
    const joined = labels.join(', ');
    if (labels.length === 2 && joined.length <= 22) return joined;
    return `${labels.length} marques`;
  }, [selectedBrands, brandOptions]);

  const modelTriggerLabel = useMemo(() => {
    if (selectedModels.length === 0) return 'Modèle';
    const labels = selectedModels.map(
      (key) => modelCatalog.find((m) => m.key === key)?.displayLabel || key.split('::')[1] || key
    );
    if (labels.length === 1) return labels[0];
    const joined = labels.join(', ');
    if (labels.length === 2 && joined.length <= 22) return joined;
    return `${labels.length} modèles`;
  }, [selectedModels, modelCatalog]);

  const priceTriggerLabel = useMemo(() => {
    const min = minPrice ? Number(minPrice) : null;
    const max = maxPrice ? Number(maxPrice) : null;
    if (min && max) return `${min.toLocaleString('fr-FR')} - ${max.toLocaleString('fr-FR')} €`;
    if (min) return `Dès ${min.toLocaleString('fr-FR')} €`;
    if (max) return `Jusqu'à ${max.toLocaleString('fr-FR')} €`;
    return 'Prix';
  }, [minPrice, maxPrice]);

  const yearTriggerLabel = useMemo(() => {
    if (minYear && maxYear) return `${minYear} - ${maxYear}`;
    if (minYear) return `Dès ${minYear}`;
    if (maxYear) return `Jusqu'à ${maxYear}`;
    return 'Année';
  }, [minYear, maxYear]);

  const fuelTriggerLabel = useMemo(() => {
    if (selectedFuels.length === 0) return 'Énergie';
    if (selectedFuels.length === 1) {
      return fuelOptions.find((f) => f.value === selectedFuels[0])?.label || selectedFuels[0];
    }
    return `${selectedFuels.length} énergies`;
  }, [selectedFuels, fuelOptions]);

  const transmissionTriggerLabel = useMemo(() => {
    if (selectedTransmissions.length === 0) return 'Boîte de vitesses';
    if (selectedTransmissions.length === 1) {
      return (
        transmissionOptions.find((t) => t.value === selectedTransmissions[0])?.label ||
        selectedTransmissions[0]
      );
    }
    return `${selectedTransmissions.length} boîtes`;
  }, [selectedTransmissions, transmissionOptions]);

  const mileageTriggerLabel = useMemo(() => {
    const min = minMileage ? Number(minMileage) : null;
    const max = maxMileage ? Number(maxMileage) : null;
    if (min && max) return `${min.toLocaleString('fr-FR')} - ${max.toLocaleString('fr-FR')} km`;
    if (min) return `Dès ${min.toLocaleString('fr-FR')} km`;
    if (max) return `Jusqu'à ${max.toLocaleString('fr-FR')} km`;
    return 'Kilométrage';
  }, [minMileage, maxMileage]);

  const toggleSelection = (list: string[], value: string): string[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  const filterBtnClasses = (isActive: boolean, isOpen: boolean) => {
    if (isActive) {
      return 'h-9 px-3.5 rounded-xl border border-slate-900 bg-slate-900 text-white text-xs sm:text-sm font-semibold hover:bg-slate-800 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap';
    }
    if (isOpen) {
      return 'h-9 px-3.5 rounded-xl border border-slate-900 bg-stone-50 text-slate-950 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap';
    }
    return 'h-9 px-3.5 rounded-xl border border-stone-200 bg-white text-slate-800 text-xs sm:text-sm font-medium hover:border-slate-400 hover:bg-stone-50 inline-flex items-center gap-1.5 transition cursor-pointer whitespace-nowrap';
  };

  const effectiveSlug = garage?.slug || slug;
  const accentColor = garage?.accentColor || '#1E3A5F';
  const cityLine = [garage?.postalCode, garage?.city].filter(Boolean).join(' ');

  const handleGoReprise = () => {
    if (onNavigateReprise) {
      onNavigateReprise();
      return;
    }
    window.history.pushState({}, '', buildPublicReprisePath(effectiveSlug));
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleGoContact = () => {
    if (onNavigateContact) {
      onNavigateContact();
      return;
    }
    window.history.pushState({}, '', `/v/${encodeURIComponent(effectiveSlug)}#contact-acces`);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleScrollTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div
      data-testid="public-garage-vehicles-page"
      className="public-storefront-root min-h-screen bg-stone-50 text-slate-900 flex flex-col"
    >
      <PublicGarageHeader
        slug={slug}
        garage={garage}
        activePage="vehicles"
        showNav={!loading && Boolean(garage?.enabled)}
        onNavigateHome={onNavigateHome}
        onNavigateVehicles={handleScrollTop}
        onNavigateReprise={handleGoReprise}
        onNavigateContact={handleGoContact}
      />

      {loading ? (
        <main className="flex-1 flex flex-col items-center justify-center py-20 px-4">
          <Loader2 className="w-7 h-7 animate-spin text-slate-600 mb-2.5" />
          <p className="text-sm text-slate-500">Chargement des véhicules...</p>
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
              className="w-full h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition cursor-pointer"
            >
              Explorer tout le catalogue
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 w-full">
          {/* Compact Page Header */}
          <section className="bg-white border-b border-stone-200">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 text-balance">
                Nos véhicules d’occasion
              </h1>
              <p className="mt-1.5 text-sm text-slate-600 flex flex-wrap items-center gap-x-2.5 gap-y-1 tabular-nums">
                <span className="font-semibold text-slate-900">
                  {listings.length}{' '}
                  {listings.length > 1 ? 'véhicules disponibles' : 'véhicule disponible'}
                </span>
                {cityLine && (
                  <>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <MapPin className="w-3.5 h-3.5 shrink-0" />
                      {cityLine}
                    </span>
                  </>
                )}
              </p>
            </div>
          </section>

          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
            {/* Mobile Compact Filter & Sort Row (< 768px only) */}
            <section
              data-testid="showroom-mobile-toolbar"
              className="md:hidden bg-white border border-stone-200 rounded-2xl p-2.5 shadow-xs space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  data-testid="showroom-mobile-filters-btn"
                  aria-expanded={isMobileFiltersOpen}
                  onClick={() => setIsMobileFiltersOpen(true)}
                  className={`h-9 px-3.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                    activeFilterCount > 0
                      ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
                      : 'border-stone-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-stone-50'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
                  <span>Filtres</span>
                  {activeFilterCount > 0 && (
                    <span
                      data-testid="showroom-mobile-filters-badge"
                      className="min-w-[18px] h-[18px] px-1 rounded-full bg-white text-slate-900 text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums"
                    >
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                <select
                  aria-label="Trier"
                  data-testid="showroom-mobile-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
                  className="h-9 px-3 rounded-full border border-stone-200 bg-white text-xs font-medium text-slate-800 hover:border-slate-400 focus:outline-none cursor-pointer min-w-0 max-w-[58%]"
                >
                  <option value="newest">Plus récents</option>
                  <option value="price_asc">Prix croissant</option>
                  <option value="price_desc">Prix décroissant</option>
                  <option value="mileage_asc">Kilométrage croissant</option>
                  <option value="year_desc">Année récente</option>
                </select>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 px-0.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-slate-700 tabular-nums">
                    {visibleListings.length}{' '}
                    {visibleListings.length > 1 ? 'résultats' : 'résultat'}
                  </span>
                  {hasActiveFilters && (
                    <button
                      type="button"
                      data-testid="showroom-mobile-inline-reset-btn"
                      onClick={resetAllFilters}
                      className="font-semibold text-slate-700 hover:text-slate-950 underline cursor-pointer"
                    >
                      Réinitialiser
                    </button>
                  )}
                </div>

                <div
                  role="group"
                  aria-label="Mode d’affichage"
                  className="inline-flex items-center p-0.5 rounded-lg border border-stone-200 bg-stone-100/80 shrink-0"
                >
                  <button
                    type="button"
                    aria-pressed={viewMode === 'list'}
                    onClick={() => handleChangeViewMode('list')}
                    className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] transition cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-white text-slate-900 font-semibold shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 font-medium'
                    }`}
                  >
                    <List className="w-3 h-3 shrink-0" />
                    <span>Liste</span>
                  </button>
                  <button
                    type="button"
                    aria-pressed={viewMode === 'grid'}
                    onClick={() => handleChangeViewMode('grid')}
                    className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-[11px] transition cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-white text-slate-900 font-semibold shadow-xs'
                        : 'text-slate-500 hover:text-slate-800 font-medium'
                    }`}
                  >
                    <LayoutGrid className="w-3 h-3 shrink-0" />
                    <span>Grille</span>
                  </button>
                </div>
              </div>
            </section>

            {/* Compact Popover Filter Bar (>= 768px only) */}
            <div
              ref={filterBarRef}
              data-testid="showroom-filter-bar"
              className="hidden md:block relative bg-white border border-stone-200 rounded-2xl p-3 sm:p-3.5 shadow-xs space-y-2.5"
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
                      className={filterBtnClasses(
                        selectedBrands.length > 0,
                        activePopover === 'brand'
                      )}
                    >
                      <span>{brandTriggerLabel}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          activePopover === 'brand' ? 'rotate-180' : ''
                        } ${selectedBrands.length > 0 ? 'text-white/80' : 'text-slate-400'}`}
                      />
                    </button>

                    {activePopover === 'brand' && (
                      <div
                        data-testid="showroom-brand-popover"
                        className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[400px] z-50 bg-white rounded-2xl shadow-xl border border-stone-200 p-4"
                      >
                        <h2 className="text-sm font-bold text-slate-900 mb-3">Marque</h2>

                        <div className="relative mb-3">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            ref={brandSearchInputRef}
                            type="text"
                            data-testid="showroom-brand-search-input"
                            value={brandSearch}
                            onChange={(e) => setBrandSearch(e.target.value)}
                            placeholder="Rechercher une marque"
                            className="w-full h-9 pl-9 pr-8 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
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
                                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-stone-50 cursor-pointer text-xs text-slate-800"
                                  >
                                    <StorefrontCheckbox
                                      checked={checked}
                                      onChange={() =>
                                        setDraftBrands((prev) => toggleSelection(prev, b.value))
                                      }
                                    />
                                    <span className="truncate font-medium">
                                      {b.label}{' '}
                                      <span className="text-slate-400 tabular-nums">
                                        ({b.count})
                                      </span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between gap-2.5">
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
                            className="px-3.5 h-9 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-50 transition cursor-pointer"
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
                            className="flex-1 h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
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
                      className={filterBtnClasses(
                        selectedModels.length > 0,
                        activePopover === 'model'
                      )}
                    >
                      <span className="truncate max-w-[180px]">{modelTriggerLabel}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform shrink-0 ${
                          activePopover === 'model' ? 'rotate-180' : ''
                        } ${selectedModels.length > 0 ? 'text-white/80' : 'text-slate-400'}`}
                      />
                    </button>

                    {activePopover === 'model' && (
                      <div
                        data-testid="showroom-model-popover"
                        className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[400px] z-50 bg-white rounded-2xl shadow-xl border border-stone-200 p-4"
                      >
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <h2 className="text-sm font-bold text-slate-900">Modèle</h2>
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
                            className="w-full h-9 pl-9 pr-8 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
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
                            <p className="text-xs text-slate-500 py-2">Aucun modèle trouvé.</p>
                          ) : (
                            <div className="grid grid-cols-2 gap-1.5">
                              {filteredModelOptions.map((m) => {
                                const checked = draftModels.includes(m.key);
                                return (
                                  <label
                                    key={m.key}
                                    data-testid={`showroom-model-option-${m.key}`}
                                    className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-stone-50 cursor-pointer text-xs text-slate-800"
                                  >
                                    <StorefrontCheckbox
                                      checked={checked}
                                      onChange={() =>
                                        setDraftModels((prev) => toggleSelection(prev, m.key))
                                      }
                                    />
                                    <span className="truncate font-medium">
                                      {m.displayLabel}{' '}
                                      <span className="text-slate-400 tabular-nums">
                                        ({m.count})
                                      </span>
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between gap-2.5">
                          <button
                            type="button"
                            data-testid="showroom-popover-clear-btn"
                            onClick={() => {
                              setSelectedModels([]);
                              setDraftModels([]);
                              setModelSearch('');
                              setActivePopover(null);
                            }}
                            className="px-3.5 h-9 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-50 transition cursor-pointer"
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
                            className="flex-1 h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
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
                      className={filterBtnClasses(
                        Boolean(minPrice || maxPrice),
                        activePopover === 'price'
                      )}
                    >
                      <span className="tabular-nums">{priceTriggerLabel}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          activePopover === 'price' ? 'rotate-180' : ''
                        } ${minPrice || maxPrice ? 'text-white/80' : 'text-slate-400'}`}
                      />
                    </button>

                    {activePopover === 'price' && (
                      <div
                        data-testid="showroom-price-popover"
                        className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[340px] z-50 bg-white rounded-2xl shadow-xl border border-stone-200 p-4"
                      >
                        <h2 className="text-sm font-bold text-slate-900 mb-3">Prix</h2>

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
                              className="w-full h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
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
                              className="w-full h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                            />
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between gap-2.5">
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
                            className="px-3.5 h-9 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-50 transition cursor-pointer"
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
                            className="flex-1 h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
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
                      className={filterBtnClasses(
                        Boolean(minYear || maxYear),
                        activePopover === 'year'
                      )}
                    >
                      <span className="tabular-nums">{yearTriggerLabel}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          activePopover === 'year' ? 'rotate-180' : ''
                        } ${minYear || maxYear ? 'text-white/80' : 'text-slate-400'}`}
                      />
                    </button>

                    {activePopover === 'year' && (
                      <div
                        data-testid="showroom-year-popover"
                        className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[340px] z-50 bg-white rounded-2xl shadow-xl border border-stone-200 p-4"
                      >
                        <h2 className="text-sm font-bold text-slate-900 mb-3">Année</h2>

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
                              className="w-full h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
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
                              className="w-full h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                            />
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between gap-2.5">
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
                            className="px-3.5 h-9 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-50 transition cursor-pointer"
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
                            className="flex-1 h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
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
                      className={filterBtnClasses(
                        selectedFuels.length > 0,
                        activePopover === 'fuel'
                      )}
                    >
                      <span>{fuelTriggerLabel}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          activePopover === 'fuel' ? 'rotate-180' : ''
                        } ${selectedFuels.length > 0 ? 'text-white/80' : 'text-slate-400'}`}
                      />
                    </button>

                    {activePopover === 'fuel' && (
                      <div
                        data-testid="showroom-fuel-popover"
                        className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[320px] z-50 bg-white rounded-2xl shadow-xl border border-stone-200 p-4"
                      >
                        <h2 className="text-sm font-bold text-slate-900 mb-3">Énergie</h2>

                        <div className="max-h-56 overflow-y-auto space-y-1">
                          {fuelOptions.length === 0 ? (
                            <p className="text-xs text-slate-500">Aucune énergie disponible.</p>
                          ) : (
                            fuelOptions.map((opt) => {
                              const checked = draftFuels.includes(opt.value);
                              return (
                                <label
                                  key={opt.value}
                                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-stone-50 cursor-pointer text-xs text-slate-800"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <StorefrontCheckbox
                                      checked={checked}
                                      onChange={() =>
                                        setDraftFuels((prev) => toggleSelection(prev, opt.value))
                                      }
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

                        <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between gap-2.5">
                          <button
                            type="button"
                            data-testid="showroom-popover-clear-btn"
                            onClick={() => {
                              setSelectedFuels([]);
                              setDraftFuels([]);
                              setActivePopover(null);
                            }}
                            className="px-3.5 h-9 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-50 transition cursor-pointer"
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
                            className="flex-1 h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                          >
                            Valider ({draftMatchingCount})
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 6. BOÎTE DE VITESSES */}
                  <div className="lg:relative">
                    <button
                      type="button"
                      data-testid="showroom-filter-transmission-btn"
                      aria-expanded={activePopover === 'transmission'}
                      onClick={() => togglePopover('transmission')}
                      className={filterBtnClasses(
                        selectedTransmissions.length > 0,
                        activePopover === 'transmission'
                      )}
                    >
                      <span>{transmissionTriggerLabel}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          activePopover === 'transmission' ? 'rotate-180' : ''
                        } ${
                          selectedTransmissions.length > 0 ? 'text-white/80' : 'text-slate-400'
                        }`}
                      />
                    </button>

                    {activePopover === 'transmission' && (
                      <div
                        data-testid="showroom-transmission-popover"
                        className="absolute top-full left-0 right-0 sm:right-auto lg:left-auto lg:right-0 mt-2 w-auto sm:w-[320px] z-50 bg-white rounded-2xl shadow-xl border border-stone-200 p-4"
                      >
                        <h2 className="text-sm font-bold text-slate-900 mb-3">
                          Boîte de vitesses
                        </h2>

                        <div className="max-h-56 overflow-y-auto space-y-1">
                          {transmissionOptions.length === 0 ? (
                            <p className="text-xs text-slate-500">Aucune boîte disponible.</p>
                          ) : (
                            transmissionOptions.map((opt) => {
                              const checked = draftTransmissions.includes(opt.value);
                              return (
                                <label
                                  key={opt.value}
                                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-stone-50 cursor-pointer text-xs text-slate-800"
                                >
                                  <span className="flex items-center gap-2 min-w-0">
                                    <StorefrontCheckbox
                                      checked={checked}
                                      onChange={() =>
                                        setDraftTransmissions((prev) =>
                                          toggleSelection(prev, opt.value)
                                        )
                                      }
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

                        <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between gap-2.5">
                          <button
                            type="button"
                            data-testid="showroom-popover-clear-btn"
                            onClick={() => {
                              setSelectedTransmissions([]);
                              setDraftTransmissions([]);
                              setActivePopover(null);
                            }}
                            className="px-3.5 h-9 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-50 transition cursor-pointer"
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
                            className="flex-1 h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                          >
                            Valider ({draftMatchingCount})
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 7. KILOMÉTRAGE */}
                  <div className="lg:relative">
                    <button
                      type="button"
                      data-testid="showroom-filter-mileage-btn"
                      aria-expanded={activePopover === 'mileage'}
                      onClick={() => togglePopover('mileage')}
                      className={filterBtnClasses(
                        Boolean(minMileage || maxMileage),
                        activePopover === 'mileage'
                      )}
                    >
                      <span className="tabular-nums">{mileageTriggerLabel}</span>
                      <ChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          activePopover === 'mileage' ? 'rotate-180' : ''
                        } ${minMileage || maxMileage ? 'text-white/80' : 'text-slate-400'}`}
                      />
                    </button>

                    {activePopover === 'mileage' && (
                      <div
                        data-testid="showroom-mileage-popover"
                        className="absolute top-full left-0 right-0 sm:right-auto lg:left-auto lg:right-0 mt-2 w-auto sm:w-[340px] z-50 bg-white rounded-2xl shadow-xl border border-stone-200 p-4"
                      >
                        <h2 className="text-sm font-bold text-slate-900 mb-3">Kilométrage</h2>

                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <label
                              htmlFor="showroom-min-mileage-input"
                              className="block text-[11px] font-semibold text-slate-500 mb-1"
                            >
                              Min km
                            </label>
                            <input
                              id="showroom-min-mileage-input"
                              data-testid="showroom-min-mileage-input"
                              type="number"
                              min={0}
                              step={5000}
                              value={draftMinMileage}
                              onChange={(e) => setDraftMinMileage(e.target.value)}
                              placeholder="Min km"
                              className="w-full h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor="showroom-max-mileage-input"
                              className="block text-[11px] font-semibold text-slate-500 mb-1"
                            >
                              Max km
                            </label>
                            <input
                              id="showroom-max-mileage-input"
                              data-testid="showroom-max-mileage-input"
                              type="number"
                              min={0}
                              step={5000}
                              value={draftMaxMileage}
                              onChange={(e) => setDraftMaxMileage(e.target.value)}
                              placeholder="Max km"
                              className="w-full h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                            />
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t border-stone-100 flex items-center justify-between gap-2.5">
                          <button
                            type="button"
                            data-testid="showroom-popover-clear-btn"
                            onClick={() => {
                              setMinMileage('');
                              setMaxMileage('');
                              setDraftMinMileage('');
                              setDraftMaxMileage('');
                              setActivePopover(null);
                            }}
                            className="px-3.5 h-9 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-700 hover:bg-stone-50 transition cursor-pointer"
                          >
                            Effacer
                          </button>
                          <button
                            type="button"
                            data-testid="showroom-popover-validate-btn"
                            onClick={() => {
                              setMinMileage(draftMinMileage);
                              setMaxMileage(draftMaxMileage);
                              setActivePopover(null);
                            }}
                            className="flex-1 h-9 px-4 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
                          >
                            Valider ({draftMatchingCount})
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-100 text-xs text-slate-500">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 tabular-nums">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    {visibleListings.length}{' '}
                    {visibleListings.length > 1 ? 'résultats' : 'résultat'}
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

                <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                  <div
                    role="group"
                    aria-label="Mode d’affichage"
                    className="inline-flex items-center p-0.5 rounded-xl border border-stone-200 bg-stone-100/80"
                  >
                    <button
                      type="button"
                      data-testid="showroom-view-list-btn"
                      aria-pressed={viewMode === 'list'}
                      onClick={() => handleChangeViewMode('list')}
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs transition cursor-pointer ${
                        viewMode === 'list'
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 font-medium'
                      }`}
                    >
                      <List className="w-3.5 h-3.5 shrink-0" />
                      <span>Liste</span>
                    </button>
                    <button
                      type="button"
                      data-testid="showroom-view-grid-btn"
                      aria-pressed={viewMode === 'grid'}
                      onClick={() => handleChangeViewMode('grid')}
                      className={`inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs transition cursor-pointer ${
                        viewMode === 'grid'
                          ? 'bg-white text-slate-900 font-semibold shadow-xs'
                          : 'text-slate-500 hover:text-slate-800 font-medium'
                      }`}
                    >
                      <LayoutGrid className="w-3.5 h-3.5 shrink-0" />
                      <span>Grille</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <label
                      htmlFor="showroom-sort-select"
                      className="text-xs text-slate-500 whitespace-nowrap"
                    >
                      Trier :
                    </label>
                    <select
                      id="showroom-sort-select"
                      data-testid="showroom-sort-select"
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
                      className="h-9 px-3 rounded-xl border border-stone-200 bg-white text-xs sm:text-sm font-medium text-slate-800 hover:border-slate-400 focus:outline-none cursor-pointer"
                    >
                      <option value="newest">Plus récents</option>
                      <option value="price_asc">Prix croissant</option>
                      <option value="price_desc">Prix décroissant</option>
                      <option value="mileage_asc">Kilométrage croissant</option>
                      <option value="year_desc">Année récente</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Uniform Vehicle Grid or Empty State */}
            {visibleListings.length === 0 ? (
              <div
                data-testid="showroom-vehicles-empty-state"
                className="bg-white border border-stone-200 rounded-2xl p-10 sm:p-12 text-center space-y-3"
              >
                <div className="w-11 h-11 rounded-xl bg-stone-100 text-slate-500 flex items-center justify-center mx-auto">
                  <CarFront className="w-5 h-5" />
                </div>
                <h2 className="text-base font-bold text-slate-900">
                  {listings.length === 0
                    ? 'Aucun véhicule en vente actuellement'
                    : 'Aucun véhicule ne correspond à vos critères'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  {listings.length === 0
                    ? 'Notre stock est mis à jour régulièrement. Contactez directement le garage pour connaître les prochains arrivages.'
                    : 'Essayez d’élargir vos filtres de recherche ou réinitialisez la sélection pour afficher tout le stock.'}
                </p>
                {hasActiveFilters ? (
                  <div className="pt-1">
                    <button
                      type="button"
                      data-testid="showroom-empty-reset-btn"
                      onClick={resetAllFilters}
                      className="h-10 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition cursor-pointer"
                    >
                      Réinitialiser les filtres
                    </button>
                  </div>
                ) : (
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={handleGoContact}
                      style={{ backgroundColor: accentColor }}
                      className="h-10 px-5 rounded-xl text-white text-sm font-bold hover:opacity-90 transition cursor-pointer"
                    >
                      Nous contacter
                    </button>
                  </div>
                )}
              </div>
            ) : viewMode === 'list' ? (
              <div
                data-testid="showroom-vehicles-list"
                className="flex flex-col gap-3.5"
              >
                {visibleListings.map((item) => {
                  const listingId = getPublicListingId(item);
                  return (
                    <PublicGarageVehicleListCard
                      key={listingId}
                      listing={item}
                      accentColor={accentColor}
                      garageName={garage?.title}
                      garageLogoUrl={garage?.logoUrl}
                      garageCity={garage?.city}
                      garagePostalCode={garage?.postalCode}
                      imageFailed={Boolean(failedCards[listingId])}
                      onImageError={(id) =>
                        setFailedCards((prev) => ({ ...prev, [id]: true }))
                      }
                      onSelect={onSelectVehicle}
                    />
                  );
                })}
              </div>
            ) : (
              <div
                data-testid="showroom-vehicles-grid"
                className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
              >
                {visibleListings.map((item) => {
                  const listingId = getPublicListingId(item);
                  return (
                    <PublicGarageVehicleCard
                      key={listingId}
                      listing={item}
                      accentColor={accentColor}
                      garageName={garage?.title}
                      garageCity={garage?.city || garage?.postalCode}
                      imageFailed={Boolean(failedCards[listingId])}
                      onImageError={(id) =>
                        setFailedCards((prev) => ({ ...prev, [id]: true }))
                      }
                      onSelect={onSelectVehicle}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </main>
      )}

      <MobileMarketplaceFiltersSheet
        scope="garage"
        isOpen={isMobileFiltersOpen}
        onClose={() => setIsMobileFiltersOpen(false)}
        listings={listings}
        fuelOptions={fuelOptions}
        transmissionOptions={transmissionOptions}
        confirmedValues={mobileConfirmedValues}
        onApply={handleApplyMobileFilters}
        onResetAll={resetAllFilters}
      />

      <PublicGarageFooter
        slug={slug}
        garage={garage}
        onNavigateHome={onNavigateHome}
        onNavigateVehicles={handleScrollTop}
        onNavigateReprise={handleGoReprise}
        onNavigateContact={handleGoContact}
        onNavigateMarketplace={onNavigateMarketplace}
      />
    </div>
  );
};
