import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CarFront,
  ChevronDown,
  Loader2,
  MapPin,
  Search,
  SlidersHorizontal,
  Store,
  X,
} from 'lucide-react';
import { PublicVehicleListing } from '../../types/garage';
import { fetchGlobalMarketplaceListings } from '../../services/publicShowroomService';
import {
  buildBrandFilterOptions,
  buildModelFilterOptions,
  countActiveMarketplaceFilters,
  filterPublicListings,
  getPublicListingId,
  pruneSelectedModelsForBrandChange,
  PublicListingSortOrder,
  sortPublicListings,
} from '../../utils/publicShowroomUtils';
import { MobileListingPhotoCarousel } from './MobileListingPhotoCarousel';
import {
  MobileMarketplaceFiltersSheet,
  MobileMarketplaceFilterValues,
} from './MobileMarketplaceFiltersSheet';
import {
  calculateDistanceKm,
  CITY_RADIUS_STEP_KM,
  Coordinates,
  DEFAULT_CITY_RADIUS_KM,
  formatCityRadiusLabel,
  FrenchUnifiedSuggestion,
  isValidCoordinates,
  MAX_CITY_RADIUS_KM,
  MIN_CITY_RADIUS_KM,
  normalizeFrenchText,
  searchFrenchLocationsAndDepartments,
} from '../../utils/geoUtils';

interface GlobalMarketplacePageProps {
  onSelectVehicle: (listing: PublicVehicleListing) => void;
  onOpenGarageShowroom: (slug: string) => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
}

type ActivePopoverKey =
  | 'brand'
  | 'model'
  | 'location'
  | 'price'
  | 'year'
  | 'fuel'
  | 'transmission';

interface CheckboxFacetOption {
  value: string;
  label: string;
  count: number;
}

function buildFacetOptions(values: (string | undefined)[]): CheckboxFacetOption[] {
  const counts = new Map<string, { label: string; count: number }>();
  for (const raw of values) {
    const trimmed = (raw || '').trim();
    if (!trimmed) continue;
    const norm = trimmed.toLowerCase();
    const existing = counts.get(norm);
    if (existing) {
      existing.count += 1;
    } else {
      counts.set(norm, { label: trimmed, count: 1 });
    }
  }
  return Array.from(counts.entries())
    .map(([value, entry]) => ({ value, label: entry.label, count: entry.count }))
    .sort((a, b) => a.label.localeCompare(b.label, 'fr', { sensitivity: 'base' }));
}

export const GlobalMarketplacePage: React.FC<GlobalMarketplacePageProps> = ({
  onSelectVehicle,
  onOpenGarageShowroom,
}) => {
  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState<PublicVehicleListing[]>([]);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});

  // Single active popover across the filter bar
  const [activePopover, setActivePopover] = useState<ActivePopoverKey | null>(null);

  // Confirmed filter states
  const [selectedBrands, setSelectedBrands] = useState<string[]>([]);
  const [selectedModels, setSelectedModels] = useState<string[]>([]);
  const [confirmedLocation, setConfirmedLocation] = useState<FrenchUnifiedSuggestion | null>(null);
  const [confirmedRadiusKm, setConfirmedRadiusKm] = useState<number>(DEFAULT_CITY_RADIUS_KM);
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minYear, setMinYear] = useState('');
  const [maxYear, setMaxYear] = useState('');
  const [selectedFuels, setSelectedFuels] = useState<string[]>([]);
  const [selectedTransmissions, setSelectedTransmissions] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<PublicListingSortOrder>('newest');
  const [isMobileFiltersOpen, setIsMobileFiltersOpen] = useState(false);

  // Draft states for whichever popover is currently open
  const [draftBrands, setDraftBrands] = useState<string[]>([]);
  const [brandSearch, setBrandSearch] = useState('');
  const [draftModels, setDraftModels] = useState<string[]>([]);
  const [modelSearch, setModelSearch] = useState('');
  const [draftLocation, setDraftLocation] = useState<FrenchUnifiedSuggestion | null>(null);
  const [draftRadiusKm, setDraftRadiusKm] = useState<number>(DEFAULT_CITY_RADIUS_KM);
  const [locationQuery, setLocationQuery] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<FrenchUnifiedSuggestion[]>([]);
  const [isSearchingLocations, setIsSearchingLocations] = useState(false);
  const [draftMinPrice, setDraftMinPrice] = useState('');
  const [draftMaxPrice, setDraftMaxPrice] = useState('');
  const [draftMinYear, setDraftMinYear] = useState('');
  const [draftMaxYear, setDraftMaxYear] = useState('');
  const [draftFuels, setDraftFuels] = useState<string[]>([]);
  const [draftTransmissions, setDraftTransmissions] = useState<string[]>([]);

  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const brandSearchInputRef = useRef<HTMLInputElement | null>(null);
  const modelSearchInputRef = useRef<HTMLInputElement | null>(null);
  const locationInputRef = useRef<HTMLInputElement | null>(null);
  const searchSeqRef = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      const items = await fetchGlobalMarketplaceListings();
      if (cancelled) return;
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
  }, []);

  // Click outside closes any open popover without touching confirmed filters
  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        filterBarRef.current &&
        !filterBarRef.current.contains(event.target as Node)
      ) {
        setActivePopover(null);
        setLocationQuery('');
        setBrandSearch('');
        setModelSearch('');
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced unified French autocomplete inside the Localisation popover
  useEffect(() => {
    if (activePopover !== 'location' || draftLocation !== null) {
      setLocationSuggestions([]);
      setIsSearchingLocations(false);
      return;
    }
    const trimmed = locationQuery.trim();
    if (trimmed.length < 2) {
      setLocationSuggestions([]);
      setIsSearchingLocations(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setIsSearchingLocations(true);
    const timer = setTimeout(async () => {
      const results = await searchFrenchLocationsAndDepartments(trimmed, {
        departmentLimit: 3,
        cityLimit: 6,
      });
      if (seq !== searchSeqRef.current) return;
      setLocationSuggestions(results);
      setIsSearchingLocations(false);
    }, 240);

    return () => clearTimeout(timer);
  }, [locationQuery, activePopover, draftLocation]);

  const brandCatalog = useMemo(() => buildBrandFilterOptions(listings), [listings]);
  const modelCatalog = useMemo(
    () => buildModelFilterOptions(listings, selectedBrands),
    [listings, selectedBrands]
  );
  const fuelOptions = useMemo(
    () => buildFacetOptions(listings.map((l) => l.fuelType)),
    [listings]
  );
  const transmissionOptions = useMemo(
    () => buildFacetOptions(listings.map((l) => l.transmission)),
    [listings]
  );
  const uniqueGaragesCount = useMemo(
    () => new Set(listings.map((l) => l.garageSlug)).size,
    [listings]
  );

  const filteredBrandOptions = useMemo(() => {
    const q = normalizeFrenchText(brandSearch);
    if (!q) return brandCatalog.alphabetical;
    return brandCatalog.alphabetical.filter((b) =>
      normalizeFrenchText(b.label).includes(q)
    );
  }, [brandCatalog.alphabetical, brandSearch]);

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

  const togglePopover = (key: ActivePopoverKey) => {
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
    } else if (key === 'location') {
      setDraftLocation(confirmedLocation);
      setDraftRadiusKm(confirmedRadiusKm);
      setLocationQuery('');
      setLocationSuggestions([]);
      if (!confirmedLocation) {
        window.setTimeout(() => locationInputRef.current?.focus(), 0);
      }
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

  const buyerCoords: Coordinates | null = useMemo(
    () =>
      confirmedLocation?.kind === 'city'
        ? { lat: confirmedLocation.lat, lng: confirmedLocation.lng }
        : null,
    [confirmedLocation]
  );

  const draftBuyerCoords: Coordinates | null = useMemo(
    () =>
      draftLocation?.kind === 'city'
        ? { lat: draftLocation.lat, lng: draftLocation.lng }
        : null,
    [draftLocation]
  );

  const visibleListings = useMemo(() => {
    const filtered = filterPublicListings(listings, {
      brands: selectedBrands,
      models: selectedModels,
      departmentCode:
        confirmedLocation?.kind === 'department' ? confirmedLocation.departmentCode : null,
      buyerLocation: buyerCoords,
      buyerCity: confirmedLocation?.kind === 'city' ? confirmedLocation.city : null,
      radiusKm: confirmedLocation?.kind === 'city' ? confirmedRadiusKm : null,
      minPrice: minPrice ? Number(minPrice) : null,
      maxPrice: maxPrice ? Number(maxPrice) : null,
      minYear: minYear ? Number(minYear) : null,
      maxYear: maxYear ? Number(maxYear) : null,
      fuelTypes: selectedFuels,
      transmissions: selectedTransmissions,
    });
    return sortPublicListings(filtered, sortBy, buyerCoords);
  }, [
    listings,
    selectedBrands,
    selectedModels,
    confirmedLocation,
    buyerCoords,
    confirmedRadiusKm,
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
    const effLoc = activePopover === 'location' ? draftLocation : confirmedLocation;
    const effRadius = activePopover === 'location' ? draftRadiusKm : confirmedRadiusKm;
    const effCoords = activePopover === 'location' ? draftBuyerCoords : buyerCoords;
    const effMinPrice = activePopover === 'price' ? draftMinPrice : minPrice;
    const effMaxPrice = activePopover === 'price' ? draftMaxPrice : maxPrice;
    const effMinYear = activePopover === 'year' ? draftMinYear : minYear;
    const effMaxYear = activePopover === 'year' ? draftMaxYear : maxYear;
    const effFuels = activePopover === 'fuel' ? draftFuels : selectedFuels;
    const effTx = activePopover === 'transmission' ? draftTransmissions : selectedTransmissions;

    return filterPublicListings(listings, {
      brands: effBrands,
      models: effModels,
      departmentCode: effLoc?.kind === 'department' ? effLoc.departmentCode : null,
      buyerLocation: effCoords,
      buyerCity: effLoc?.kind === 'city' ? effLoc.city : null,
      radiusKm: effLoc?.kind === 'city' ? effRadius : null,
      minPrice: effMinPrice ? Number(effMinPrice) : null,
      maxPrice: effMaxPrice ? Number(effMaxPrice) : null,
      minYear: effMinYear ? Number(effMinYear) : null,
      maxYear: effMaxYear ? Number(effMaxYear) : null,
      fuelTypes: effFuels,
      transmissions: effTx,
    }).length;
  }, [
    listings,
    activePopover,
    draftBrands,
    selectedBrands,
    draftModels,
    selectedModels,
    draftLocation,
    confirmedLocation,
    draftRadiusKm,
    confirmedRadiusKm,
    draftBuyerCoords,
    buyerCoords,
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
      confirmedLocation !== null ||
      minPrice ||
      maxPrice ||
      minYear ||
      maxYear ||
      selectedFuels.length > 0 ||
      selectedTransmissions.length > 0
  );

  const activeFilterCount = useMemo(
    () =>
      countActiveMarketplaceFilters({
        brandsCount: selectedBrands.length,
        modelsCount: selectedModels.length,
        hasLocation: confirmedLocation !== null,
        minPrice,
        maxPrice,
        minYear,
        maxYear,
        fuelsCount: selectedFuels.length,
        transmissionsCount: selectedTransmissions.length,
      }),
    [
      selectedBrands.length,
      selectedModels.length,
      confirmedLocation,
      minPrice,
      maxPrice,
      minYear,
      maxYear,
      selectedFuels.length,
      selectedTransmissions.length,
    ]
  );

  const mobileConfirmedValues: MobileMarketplaceFilterValues = useMemo(
    () => ({
      brands: selectedBrands,
      models: selectedModels,
      location: confirmedLocation,
      radiusKm: confirmedRadiusKm,
      minPrice,
      maxPrice,
      minYear,
      maxYear,
      fuels: selectedFuels,
      transmissions: selectedTransmissions,
    }),
    [
      selectedBrands,
      selectedModels,
      confirmedLocation,
      confirmedRadiusKm,
      minPrice,
      maxPrice,
      minYear,
      maxYear,
      selectedFuels,
      selectedTransmissions,
    ]
  );

  const handleApplyMobileFilters = (next: MobileMarketplaceFilterValues) => {
    setSelectedBrands(next.brands);
    setSelectedModels(next.models);
    setConfirmedLocation(next.location);
    setConfirmedRadiusKm(next.radiusKm);
    if (next.location?.kind !== 'city' && sortBy === 'distance_asc') {
      setSortBy('newest');
    }
    setMinPrice(next.minPrice);
    setMaxPrice(next.maxPrice);
    setMinYear(next.minYear);
    setMaxYear(next.maxYear);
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
    setConfirmedLocation(null);
    setDraftLocation(null);
    setConfirmedRadiusKm(DEFAULT_CITY_RADIUS_KM);
    setDraftRadiusKm(DEFAULT_CITY_RADIUS_KM);
    setLocationQuery('');
    setLocationSuggestions([]);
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
      (val) => brandCatalog.alphabetical.find((b) => b.value === val)?.label || val
    );
    if (labels.length === 1) return labels[0];
    const joined = labels.join(', ');
    if (labels.length === 2 && joined.length <= 22) return joined;
    return `${labels.length} marques`;
  }, [selectedBrands, brandCatalog.alphabetical]);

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

  const locationPillLabel = useMemo(() => {
    if (!confirmedLocation) return 'Localisation';
    if (confirmedLocation.kind === 'department') return confirmedLocation.label;
    const radiusPart = confirmedRadiusKm > 0 ? `+${confirmedRadiusKm} km` : '0 km';
    return `${confirmedLocation.label} · ${radiusPart}`;
  }, [confirmedLocation, confirmedRadiusKm]);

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

  return (
    <div
      data-testid="global-marketplace-page"
      className="public-storefront-root min-h-screen bg-stone-50 text-slate-900 flex flex-col"
    >
      {/* Clean Public Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-12 md:h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0f172a] text-white flex items-center justify-center shrink-0">
              <CarFront className="w-4 h-4" />
            </div>
            <span className="font-bold text-sm sm:text-base tracking-tight text-slate-900 truncate whitespace-nowrap">
              Catalogue Auto Pro
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-3.5 md:px-6 py-3 md:py-6 space-y-2.5 md:space-y-5">
        {/* Editorial Header */}
        <section className="space-y-0.5 md:space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] md:text-xs font-semibold text-slate-500 tabular-nums">
            <span>
              {listings.length} {listings.length > 1 ? 'véhicules disponibles' : 'véhicule disponible'}
            </span>
            <span>·</span>
            <span>
              {uniqueGaragesCount} {uniqueGaragesCount > 1 ? 'garages partenaires' : 'garage partenaire'}
            </span>
          </div>
          <h1 className="text-lg md:text-2xl font-extrabold tracking-tight text-slate-950 leading-snug">
            Véhicules d’occasion sélectionnés par nos garages
          </h1>
          <p className="hidden md:block text-xs sm:text-sm text-slate-600 max-w-3xl">
            Comparez les offres multi-garages, filtrez par marque, localisation ou budget et contactez directement le vendeur.
          </p>
        </section>

        {/* Mobile Compact Filter & Sort Row (< 768px only) */}
        <section
          data-testid="marketplace-mobile-toolbar"
          className="md:hidden bg-white border border-slate-200 rounded-2xl p-2.5 shadow-xs space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="marketplace-mobile-filters-btn"
              aria-expanded={isMobileFiltersOpen}
              onClick={() => setIsMobileFiltersOpen(true)}
              className={`h-9 px-3.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 ${
                activeFilterCount > 0
                  ? 'border-[#0f172a] bg-[#0f172a] text-white hover:bg-slate-800'
                  : 'border-slate-200 bg-white text-slate-900 hover:border-slate-400 hover:bg-slate-50'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
              <span>Filtres</span>
              {activeFilterCount > 0 && (
                <span
                  data-testid="marketplace-mobile-filters-badge"
                  className="min-w-[18px] h-[18px] px-1 rounded-full bg-white text-[#0f172a] text-[10px] font-extrabold inline-flex items-center justify-center tabular-nums"
                >
                  {activeFilterCount}
                </span>
              )}
            </button>

            <select
              aria-label="Trier"
              data-testid="marketplace-mobile-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
              className="h-9 px-3 rounded-full border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:border-slate-400 focus:outline-none cursor-pointer min-w-0 max-w-[58%]"
            >
              <option value="newest">Plus récents</option>
              {buyerCoords && <option value="distance_asc">Plus proches d’abord</option>}
              <option value="price_asc">Prix croissant</option>
              <option value="price_desc">Prix décroissant</option>
              <option value="mileage_asc">Kilométrage croissant</option>
              <option value="year_desc">Année récente</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-[11px] text-slate-500 px-0.5">
            <span className="font-semibold text-slate-700 tabular-nums">
              {visibleListings.length}{' '}
              {visibleListings.length > 1 ? 'annonces affichées' : 'annonce affichée'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                data-testid="marketplace-mobile-inline-reset-btn"
                onClick={resetAllFilters}
                className="font-semibold text-slate-700 hover:text-slate-950 underline cursor-pointer"
              >
                Réinitialiser
              </button>
            )}
          </div>
        </section>

        {/* Desktop Unified La Centrale / Leboncoin Filter Pill Bar (>= 768px only) */}
        <section
          ref={filterBarRef}
          className="hidden md:block relative bg-white border border-slate-200 rounded-2xl p-3 sm:p-3.5 shadow-xs space-y-2.5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* 1. MARQUE */}
              <div className="lg:relative">
                <button
                  type="button"
                  data-testid="marketplace-filter-brand-btn"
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
                    data-testid="marketplace-brand-popover"
                    className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[420px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900 mb-3">Marque</h3>

                    <div className="relative mb-3">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={brandSearchInputRef}
                        type="text"
                        data-testid="marketplace-brand-search-input"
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

                    <div className="max-h-64 overflow-y-auto pr-1 space-y-3">
                      {brandSearch.trim() === '' && (
                        <div>
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                            Marques les plus recherchées
                          </p>
                          <div className="grid grid-cols-2 gap-1.5">
                            {brandCatalog.popular.map((b) => {
                              const checked = draftBrands.includes(b.value);
                              return (
                                <label
                                  key={`pop-${b.value}`}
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
                          <div className="border-t border-slate-100 mt-3 pt-3">
                            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                              Toutes les marques
                            </p>
                          </div>
                        </div>
                      )}

                      {filteredBrandOptions.length === 0 ? (
                        <p className="text-xs text-slate-500 py-2">Aucune marque trouvée.</p>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5">
                          {filteredBrandOptions.map((b) => {
                            const checked = draftBrands.includes(b.value);
                            return (
                              <label
                                key={`all-${b.value}`}
                                data-testid={`marketplace-brand-option-${b.value}`}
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
                        data-testid="marketplace-popover-clear-btn"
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
                        data-testid="marketplace-popover-validate-btn"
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

              {/* 1b. MODÈLE (linked to Marque) */}
              <div className="lg:relative">
                <button
                  type="button"
                  data-testid="marketplace-filter-model-btn"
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
                    data-testid="marketplace-model-popover"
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
                        data-testid="marketplace-model-search-input"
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

                    <div className="max-h-64 overflow-y-auto pr-1">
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
                                data-testid={`marketplace-model-option-${m.key}`}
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
                        data-testid="marketplace-popover-clear-btn"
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
                        data-testid="marketplace-popover-validate-btn"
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

              {/* 2. LOCALISATION */}
              <div className="lg:relative">
                <button
                  type="button"
                  data-testid="marketplace-filter-location-btn"
                  aria-expanded={activePopover === 'location'}
                  onClick={() => togglePopover('location')}
                  className={pillClasses(confirmedLocation !== null, activePopover === 'location')}
                >
                  <MapPin
                    className={`w-3.5 h-3.5 shrink-0 ${
                      confirmedLocation ? 'text-white/90' : 'text-slate-400'
                    }`}
                  />
                  <span className="tabular-nums truncate max-w-[200px]">{locationPillLabel}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform shrink-0 ${
                      activePopover === 'location' ? 'rotate-180' : ''
                    } ${confirmedLocation ? 'text-white/80' : 'text-slate-400'}`}
                  />
                </button>

                {activePopover === 'location' && (
                  <div
                    data-testid="marketplace-location-popover"
                    className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[360px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900 mb-3">Localisation</h3>

                    {draftLocation ? (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                          <div className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-[#0f172a] text-white text-xs font-semibold min-w-0 max-w-full">
                            <MapPin className="w-3 h-3 shrink-0" />
                            <span data-testid="marketplace-popover-city-chip" className="truncate">
                              {draftLocation.label}
                            </span>
                            <button
                              type="button"
                              data-testid="marketplace-popover-chip-remove-btn"
                              aria-label="Changer de localisation"
                              onClick={() => {
                                setDraftLocation(null);
                                setLocationQuery('');
                                setLocationSuggestions([]);
                                window.setTimeout(() => locationInputRef.current?.focus(), 0);
                              }}
                              className="p-0.5 rounded hover:bg-white/20 transition cursor-pointer shrink-0"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                          <span className="text-[11px] font-medium text-slate-400 shrink-0">
                            {draftLocation.kind === 'department' ? 'Département' : 'Ville'}
                          </span>
                        </div>

                        {draftLocation.kind === 'city' && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <label
                                htmlFor="marketplace-radius-slider"
                                className="font-medium text-slate-600"
                              >
                                Dans un rayon de
                              </label>
                              <span
                                data-testid="marketplace-radius-value"
                                className="font-bold text-slate-950 tabular-nums"
                              >
                                {formatCityRadiusLabel(draftRadiusKm)}
                              </span>
                            </div>
                            <input
                              id="marketplace-radius-slider"
                              data-testid="marketplace-radius-slider"
                              type="range"
                              min={MIN_CITY_RADIUS_KM}
                              max={MAX_CITY_RADIUS_KM}
                              step={CITY_RADIUS_STEP_KM}
                              value={draftRadiusKm}
                              onChange={(e) => setDraftRadiusKm(Number(e.target.value))}
                              className="w-full h-1.5 accent-[#0f172a] cursor-pointer"
                            />
                            <div className="flex items-center justify-between text-[11px] text-slate-400 tabular-nums">
                              <span>0 km</span>
                              <span>200 km</span>
                            </div>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="relative">
                          <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <input
                            ref={locationInputRef}
                            type="text"
                            data-testid="marketplace-city-input"
                            value={locationQuery}
                            onChange={(e) => setLocationQuery(e.target.value)}
                            placeholder="Ville, code postal ou département..."
                            className="w-full h-9 pl-9 pr-8 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
                          />
                          {locationQuery && (
                            <button
                              type="button"
                              aria-label="Effacer la saisie"
                              onClick={() => {
                                setLocationQuery('');
                                setLocationSuggestions([]);
                                locationInputRef.current?.focus();
                              }}
                              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        {locationQuery.trim().length < 2 ? (
                          <p className="text-xs text-slate-500 pt-1">
                            Saisissez une ville, un code postal ou un département (ex. 35, Rennes)...
                          </p>
                        ) : isSearchingLocations && locationSuggestions.length === 0 ? (
                          <div className="py-2 text-xs text-slate-500 flex items-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Recherche de villes et départements...</span>
                          </div>
                        ) : locationSuggestions.length === 0 ? (
                          <p className="text-xs text-slate-500 pt-1">
                            Aucune ville ou département trouvé.
                          </p>
                        ) : (
                          <div
                            role="listbox"
                            data-testid="marketplace-location-suggestions"
                            className="max-h-56 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-100"
                          >
                            {locationSuggestions.map((item) => (
                              <button
                                key={item.id}
                                type="button"
                                role="option"
                                aria-selected={false}
                                data-testid={
                                  item.kind === 'department'
                                    ? `marketplace-suggestion-dept-${item.departmentCode}`
                                    : `marketplace-suggestion-city-${item.postcode || item.city}`
                                }
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => {
                                  setDraftLocation(item);
                                  setDraftRadiusKm(DEFAULT_CITY_RADIUS_KM);
                                  setLocationQuery('');
                                  setLocationSuggestions([]);
                                }}
                                className="w-full text-left px-3 py-2 hover:bg-slate-50 transition flex items-center justify-between gap-2 cursor-pointer"
                              >
                                <div className="flex items-center gap-2 min-w-0">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-slate-900 truncate">
                                      {item.label}
                                    </div>
                                    {item.kind === 'city' && item.context && (
                                      <div className="text-[11px] text-slate-500 truncate">
                                        {item.context}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                    item.kind === 'department'
                                      ? 'bg-slate-100 text-slate-700'
                                      : 'bg-stone-100 text-slate-600'
                                  }`}
                                >
                                  {item.kind === 'department' ? 'Département' : 'Ville'}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        data-testid="marketplace-popover-clear-btn"
                        onClick={() => {
                          setConfirmedLocation(null);
                          setDraftLocation(null);
                          setConfirmedRadiusKm(DEFAULT_CITY_RADIUS_KM);
                          setDraftRadiusKm(DEFAULT_CITY_RADIUS_KM);
                          setLocationQuery('');
                          setLocationSuggestions([]);
                          if (sortBy === 'distance_asc') setSortBy('newest');
                          setActivePopover(null);
                        }}
                        className="px-3.5 h-9 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                      >
                        Effacer
                      </button>
                      <button
                        type="button"
                        data-testid="marketplace-popover-validate-btn"
                        onClick={() => {
                          setConfirmedLocation(draftLocation);
                          setConfirmedRadiusKm(draftRadiusKm);
                          if (draftLocation?.kind !== 'city' && sortBy === 'distance_asc') {
                            setSortBy('newest');
                          }
                          setLocationQuery('');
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
                  data-testid="marketplace-filter-price-btn"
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
                    data-testid="marketplace-price-popover"
                    className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[340px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900 mb-3">Prix</h3>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="marketplace-min-price-input"
                          className="block text-[11px] font-semibold text-slate-500 mb-1"
                        >
                          Prix min (€)
                        </label>
                        <input
                          id="marketplace-min-price-input"
                          data-testid="marketplace-min-price-input"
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
                          htmlFor="marketplace-max-price-input"
                          className="block text-[11px] font-semibold text-slate-500 mb-1"
                        >
                          Prix max (€)
                        </label>
                        <input
                          id="marketplace-max-price-input"
                          data-testid="marketplace-max-price-input"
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
                        data-testid="marketplace-popover-clear-btn"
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
                        data-testid="marketplace-popover-validate-btn"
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
                  data-testid="marketplace-filter-year-btn"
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
                    data-testid="marketplace-year-popover"
                    className="absolute top-full left-0 right-0 sm:right-auto mt-2 w-auto sm:w-[340px] z-50 bg-white rounded-2xl shadow-xl border border-slate-200 p-4"
                  >
                    <h3 className="text-sm font-bold text-slate-900 mb-3">Année</h3>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label
                          htmlFor="marketplace-min-year-input"
                          className="block text-[11px] font-semibold text-slate-500 mb-1"
                        >
                          Année min
                        </label>
                        <input
                          id="marketplace-min-year-input"
                          data-testid="marketplace-min-year-input"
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
                          htmlFor="marketplace-max-year-input"
                          className="block text-[11px] font-semibold text-slate-500 mb-1"
                        >
                          Année max
                        </label>
                        <input
                          id="marketplace-max-year-input"
                          data-testid="marketplace-max-year-input"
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
                        data-testid="marketplace-popover-clear-btn"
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
                        data-testid="marketplace-popover-validate-btn"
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
                  data-testid="marketplace-filter-fuel-btn"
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
                    data-testid="marketplace-fuel-popover"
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
                        data-testid="marketplace-popover-clear-btn"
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
                        data-testid="marketplace-popover-validate-btn"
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
                  data-testid="marketplace-filter-transmission-btn"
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
                    data-testid="marketplace-transmission-popover"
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
                        data-testid="marketplace-popover-clear-btn"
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
                        data-testid="marketplace-popover-validate-btn"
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
              <select
                aria-label="Trier"
                data-testid="marketplace-sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
                className="h-9 px-3.5 rounded-full border border-slate-200 bg-white text-xs sm:text-sm font-medium text-slate-800 hover:border-slate-400 focus:outline-none cursor-pointer"
              >
                <option value="newest">Plus récents</option>
                {buyerCoords && <option value="distance_asc">Plus proches d’abord</option>}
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
              {visibleListings.length}{' '}
              {visibleListings.length > 1 ? 'annonces affichées' : 'annonce affichée'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                data-testid="marketplace-reset-filters-btn"
                onClick={resetAllFilters}
                className="font-semibold text-slate-700 hover:text-slate-950 underline cursor-pointer"
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>
        </section>

        {/* Results Grid */}
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center">
            <Loader2 className="w-7 h-7 animate-spin text-slate-600 mb-2.5" />
            <p className="text-sm text-slate-500">Chargement du catalogue...</p>
          </div>
        ) : visibleListings.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-1.5">
            <p className="text-sm font-bold text-slate-900">Aucun véhicule trouvé</p>
            <p className="text-xs sm:text-sm text-slate-500">
              Modifiez vos filtres ou élargissez votre recherche.
            </p>
          </div>
        ) : (
          <section
            data-testid="marketplace-vehicles-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
          >
            {visibleListings.map((item) => {
              const listingId = getPublicListingId(item);
              const thumb = item.photos?.[0];
              const isBroken = !thumb || failedCards[listingId];
              const distanceKm =
                buyerCoords && isValidCoordinates(item.lat, item.lng)
                  ? calculateDistanceKm(
                      buyerCoords.lat,
                      buyerCoords.lng,
                      item.lat!,
                      item.lng!
                    )
                  : null;
              const specsSummary = [
                item.year,
                `${item.mileage.toLocaleString('fr-FR')} km`,
                item.fuelType,
                item.transmission,
              ]
                .filter(Boolean)
                .join(' · ');

              return (
                <article
                  key={listingId}
                  data-testid={`marketplace-vehicle-card-${listingId}`}
                  onClick={() => onSelectVehicle(item)}
                  className="group bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md hover:border-stone-300 transition flex flex-col cursor-pointer"
                >
                  <div className="relative aspect-[16/10] w-full bg-stone-100 overflow-hidden">
                    <div className="hidden md:block w-full h-full">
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
                          <CarFront className="w-9 h-9 stroke-[1.5]" />
                          <span className="text-xs font-medium text-slate-500">
                            {item.brand} {item.model}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="md:hidden w-full h-full">
                      <MobileListingPhotoCarousel
                        photos={item.photos}
                        brand={item.brand}
                        model={item.model}
                        listingId={listingId}
                        isCardFailed={Boolean(failedCards[listingId])}
                        onImageError={() =>
                          setFailedCards((prev) => ({ ...prev, [listingId]: true }))
                        }
                      />
                    </div>
                  </div>

                  <div className="px-3.5 py-3 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-0.5">
                      <div className="flex items-start justify-between gap-2.5">
                        <h2 className="text-[15px] font-bold text-slate-900 leading-tight">
                          {item.brand} {item.model}
                        </h2>
                        <span className="text-[15px] font-extrabold text-slate-950 tabular-nums shrink-0 leading-tight">
                          {item.sellingPrice > 0
                            ? `${item.sellingPrice.toLocaleString('fr-FR')} €`
                            : '—'}
                        </span>
                      </div>

                      {item.commercialDesignation && (
                        <p className="text-xs font-medium text-slate-600 truncate">
                          {item.commercialDesignation}
                        </p>
                      )}

                      <p className="text-xs text-slate-500 tabular-nums truncate pt-0.5">
                        {specsSummary}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        data-testid={`marketplace-garage-link-${item.garageSlug}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenGarageShowroom(item.garageSlug);
                        }}
                        className="font-semibold text-slate-700 hover:text-slate-950 hover:underline inline-flex items-center gap-1.5 min-w-0 truncate cursor-pointer"
                      >
                        <Store className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">{item.garageTitle}</span>
                      </button>

                      {(item.garageCity || item.garagePostalCode || distanceKm !== null) && (
                        <span
                          data-testid={`marketplace-card-location-${listingId}`}
                          className="text-slate-500 shrink-0 inline-flex items-center gap-1 tabular-nums"
                        >
                          <MapPin className="w-3 h-3" />
                          {[
                            item.garageCity || item.garagePostalCode,
                            distanceKm !== null ? `${distanceKm} km` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      <MobileMarketplaceFiltersSheet
        isOpen={isMobileFiltersOpen}
        onClose={() => setIsMobileFiltersOpen(false)}
        listings={listings}
        brandCatalog={brandCatalog}
        fuelOptions={fuelOptions}
        transmissionOptions={transmissionOptions}
        confirmedValues={mobileConfirmedValues}
        onApply={handleApplyMobileFilters}
        onResetAll={resetAllFilters}
      />
    </div>
  );
};
