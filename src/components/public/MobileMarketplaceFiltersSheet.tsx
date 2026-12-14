import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Loader2, MapPin, Search, SlidersHorizontal, X } from 'lucide-react';
import { PublicVehicleListing } from '../../types/garage';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  buildBrandFilterOptions,
  buildGarageBrandFilterOptions,
  buildModelFilterOptions,
  filterPublicListings,
  getCollapsibleFilterSlice,
  pruneSelectedModelsForBrandChange,
} from '../../utils/publicShowroomUtils';
import {
  CITY_RADIUS_STEP_KM,
  Coordinates,
  DEFAULT_CITY_RADIUS_KM,
  formatCityRadiusLabel,
  FrenchUnifiedSuggestion,
  MAX_CITY_RADIUS_KM,
  MIN_CITY_RADIUS_KM,
  normalizeFrenchText,
  searchFrenchLocationsAndDepartments,
} from '../../utils/geoUtils';
import { StorefrontCheckbox } from './StorefrontCheckbox';

export interface MobileMarketplaceFilterValues {
  brands: string[];
  models: string[];
  location: FrenchUnifiedSuggestion | null;
  radiusKm: number;
  minPrice: string;
  maxPrice: string;
  minYear: string;
  maxYear: string;
  minMileage?: string;
  maxMileage?: string;
  fuels: string[];
  transmissions: string[];
}

interface FacetOption {
  value: string;
  label: string;
  count: number;
}

interface MobileMarketplaceFiltersSheetProps {
  scope?: 'marketplace' | 'garage';
  isOpen: boolean;
  onClose: () => void;
  listings: PublicVehicleListing[];
  brandCatalog?: ReturnType<typeof buildBrandFilterOptions>;
  fuelOptions: FacetOption[];
  transmissionOptions: FacetOption[];
  confirmedValues: MobileMarketplaceFilterValues;
  onApply: (next: MobileMarketplaceFilterValues) => void;
  onResetAll: () => void;
}

const COMPACT_GARAGE_FILTER_THRESHOLD = 5;
const COLLAPSED_LIST_LIMIT = 6;

const toggleSelection = (list: string[], value: string): string[] =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

export const MobileMarketplaceFiltersSheet: React.FC<MobileMarketplaceFiltersSheetProps> = ({
  scope = 'marketplace',
  isOpen,
  onClose,
  listings,
  brandCatalog,
  fuelOptions,
  transmissionOptions,
  confirmedValues,
  onApply,
  onResetAll,
}) => {
  useBodyScrollLock(isOpen);

  const isGarageScope = scope === 'garage';

  const [draftBrands, setDraftBrands] = useState<string[]>(confirmedValues.brands);
  const [draftModels, setDraftModels] = useState<string[]>(confirmedValues.models);
  const [draftLocation, setDraftLocation] = useState<FrenchUnifiedSuggestion | null>(
    confirmedValues.location
  );
  const [draftRadiusKm, setDraftRadiusKm] = useState<number>(confirmedValues.radiusKm);
  const [draftMinPrice, setDraftMinPrice] = useState<string>(confirmedValues.minPrice);
  const [draftMaxPrice, setDraftMaxPrice] = useState<string>(confirmedValues.maxPrice);
  const [draftMinYear, setDraftMinYear] = useState<string>(confirmedValues.minYear);
  const [draftMaxYear, setDraftMaxYear] = useState<string>(confirmedValues.maxYear);
  const [draftMinMileage, setDraftMinMileage] = useState<string>(
    confirmedValues.minMileage ?? ''
  );
  const [draftMaxMileage, setDraftMaxMileage] = useState<string>(
    confirmedValues.maxMileage ?? ''
  );
  const [draftFuels, setDraftFuels] = useState<string[]>(confirmedValues.fuels);
  const [draftTransmissions, setDraftTransmissions] = useState<string[]>(
    confirmedValues.transmissions
  );

  const [brandSearch, setBrandSearch] = useState('');
  const [modelSearch, setModelSearch] = useState('');
  const [showAllBrands, setShowAllBrands] = useState(false);
  const [showAllModels, setShowAllModels] = useState(false);
  const [locationQuery, setLocationQuery] = useState('');
  const [locationSuggestions, setLocationSuggestions] = useState<FrenchUnifiedSuggestion[]>([]);
  const [isSearchingLocations, setIsSearchingLocations] = useState(false);

  const searchSeqRef = useRef(0);

  // Sync draft state each time the mobile sheet opens
  useEffect(() => {
    if (!isOpen) return;
    setDraftBrands(confirmedValues.brands);
    setDraftModels(confirmedValues.models);
    setDraftLocation(confirmedValues.location);
    setDraftRadiusKm(confirmedValues.radiusKm);
    setDraftMinPrice(confirmedValues.minPrice);
    setDraftMaxPrice(confirmedValues.maxPrice);
    setDraftMinYear(confirmedValues.minYear);
    setDraftMaxYear(confirmedValues.maxYear);
    setDraftMinMileage(confirmedValues.minMileage ?? '');
    setDraftMaxMileage(confirmedValues.maxMileage ?? '');
    setDraftFuels(confirmedValues.fuels);
    setDraftTransmissions(confirmedValues.transmissions);
    setBrandSearch('');
    setModelSearch('');
    setShowAllBrands(false);
    setShowAllModels(false);
    setLocationQuery('');
    setLocationSuggestions([]);
  }, [isOpen, confirmedValues]);

  // Close sheet automatically if viewport widens to tablet/desktop (>= 768px)
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 768px)');
    const handleChange = (e: MediaQueryListEvent) => {
      if (e.matches) onClose();
    };
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, [isOpen, onClose]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  // Unified French location & department autocomplete inside sheet (marketplace only)
  useEffect(() => {
    if (!isOpen || isGarageScope || draftLocation !== null) {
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
  }, [isOpen, isGarageScope, locationQuery, draftLocation]);

  const effectiveBrandOptions = useMemo(() => {
    if (isGarageScope) {
      return buildGarageBrandFilterOptions(listings);
    }
    if (brandCatalog?.alphabetical) {
      return brandCatalog.alphabetical;
    }
    return buildBrandFilterOptions(listings).alphabetical;
  }, [isGarageScope, brandCatalog, listings]);

  const showBrandSearch =
    !isGarageScope || effectiveBrandOptions.length > COMPACT_GARAGE_FILTER_THRESHOLD;

  const filteredBrandOptions = useMemo(() => {
    if (!showBrandSearch) return effectiveBrandOptions;
    const q = normalizeFrenchText(brandSearch);
    if (!q) return effectiveBrandOptions;
    return effectiveBrandOptions.filter((b) => normalizeFrenchText(b.label).includes(q));
  }, [effectiveBrandOptions, brandSearch, showBrandSearch]);

  const brandSlice = useMemo(() => {
    if (isGarageScope && effectiveBrandOptions.length <= COMPACT_GARAGE_FILTER_THRESHOLD) {
      return {
        visibleItems: filteredBrandOptions,
        hiddenCount: 0,
        isCollapsible: false,
      };
    }
    return getCollapsibleFilterSlice(filteredBrandOptions, {
      expanded: showAllBrands,
      searchQuery: showBrandSearch ? brandSearch : '',
      limit: COLLAPSED_LIST_LIMIT,
      isSelected: (b) => draftBrands.includes(b.value),
    });
  }, [
    isGarageScope,
    effectiveBrandOptions.length,
    filteredBrandOptions,
    showAllBrands,
    showBrandSearch,
    brandSearch,
    draftBrands,
  ]);

  const draftModelCatalog = useMemo(
    () => buildModelFilterOptions(listings, draftBrands),
    [listings, draftBrands]
  );

  const showModelSearch =
    !isGarageScope || draftModelCatalog.length > COMPACT_GARAGE_FILTER_THRESHOLD;

  const filteredModelOptions = useMemo(() => {
    if (!showModelSearch) return draftModelCatalog;
    const q = normalizeFrenchText(modelSearch);
    if (!q) return draftModelCatalog;
    return draftModelCatalog.filter(
      (m) =>
        normalizeFrenchText(m.displayLabel).includes(q) ||
        normalizeFrenchText(m.modelLabel).includes(q) ||
        normalizeFrenchText(m.brandLabel).includes(q)
    );
  }, [draftModelCatalog, modelSearch, showModelSearch]);

  const modelSlice = useMemo(() => {
    if (isGarageScope && draftModelCatalog.length <= COMPACT_GARAGE_FILTER_THRESHOLD) {
      return {
        visibleItems: filteredModelOptions,
        hiddenCount: 0,
        isCollapsible: false,
      };
    }
    return getCollapsibleFilterSlice(filteredModelOptions, {
      expanded: showAllModels,
      searchQuery: showModelSearch ? modelSearch : '',
      limit: COLLAPSED_LIST_LIMIT,
      isSelected: (m) => draftModels.includes(m.key),
    });
  }, [
    isGarageScope,
    draftModelCatalog.length,
    filteredModelOptions,
    showAllModels,
    showModelSearch,
    modelSearch,
    draftModels,
  ]);

  const draftCoords: Coordinates | null = useMemo(
    () =>
      !isGarageScope && draftLocation?.kind === 'city'
        ? { lat: draftLocation.lat, lng: draftLocation.lng }
        : null,
    [isGarageScope, draftLocation]
  );

  const draftMatchingCount = useMemo(
    () =>
      filterPublicListings(listings, {
        brands: draftBrands,
        models: draftModels,
        departmentCode:
          !isGarageScope && draftLocation?.kind === 'department'
            ? draftLocation.departmentCode
            : null,
        buyerLocation: draftCoords,
        buyerCity: !isGarageScope && draftLocation?.kind === 'city' ? draftLocation.city : null,
        radiusKm: !isGarageScope && draftLocation?.kind === 'city' ? draftRadiusKm : null,
        minPrice: draftMinPrice ? Number(draftMinPrice) : null,
        maxPrice: draftMaxPrice ? Number(draftMaxPrice) : null,
        minYear: draftMinYear ? Number(draftMinYear) : null,
        maxYear: draftMaxYear ? Number(draftMaxYear) : null,
        minMileage: isGarageScope && draftMinMileage ? Number(draftMinMileage) : null,
        maxMileage: isGarageScope && draftMaxMileage ? Number(draftMaxMileage) : null,
        fuelTypes: draftFuels,
        transmissions: draftTransmissions,
      }).length,
    [
      listings,
      isGarageScope,
      draftBrands,
      draftModels,
      draftLocation,
      draftCoords,
      draftRadiusKm,
      draftMinPrice,
      draftMaxPrice,
      draftMinYear,
      draftMaxYear,
      draftMinMileage,
      draftMaxMileage,
      draftFuels,
      draftTransmissions,
    ]
  );

  if (!isOpen) return null;

  const handleResetInsideSheet = () => {
    setDraftBrands([]);
    setDraftModels([]);
    setDraftLocation(null);
    setDraftRadiusKm(DEFAULT_CITY_RADIUS_KM);
    setDraftMinPrice('');
    setDraftMaxPrice('');
    setDraftMinYear('');
    setDraftMaxYear('');
    setDraftMinMileage('');
    setDraftMaxMileage('');
    setDraftFuels([]);
    setDraftTransmissions([]);
    setBrandSearch('');
    setModelSearch('');
    setShowAllBrands(false);
    setShowAllModels(false);
    setLocationQuery('');
    setLocationSuggestions([]);
    onResetAll();
  };

  const handleApplySheet = () => {
    onApply({
      brands: draftBrands,
      models: draftModels,
      location: isGarageScope ? null : draftLocation,
      radiusKm: draftRadiusKm,
      minPrice: draftMinPrice,
      maxPrice: draftMaxPrice,
      minYear: draftMinYear,
      maxYear: draftMaxYear,
      ...(isGarageScope
        ? {
            minMileage: draftMinMileage,
            maxMileage: draftMaxMileage,
          }
        : {}),
      fuels: draftFuels,
      transmissions: draftTransmissions,
    });
    onClose();
  };

  return (
    <div
      data-testid="marketplace-mobile-filters-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[1px] flex items-end md:hidden ag-backdrop-fade-in"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Filtres"
        data-testid="marketplace-mobile-filters-sheet"
        onClick={(e) => e.stopPropagation()}
        className="w-full bg-white text-slate-900 rounded-t-3xl border-t border-slate-200 shadow-2xl max-h-[86dvh] flex flex-col overflow-hidden ag-sheet-slide-up"
      >
        {/* Top Grab Handle & Header */}
        <div className="px-4 pt-2.5 pb-3 border-b border-slate-200 shrink-0 bg-white">
          <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mb-2.5" />
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <SlidersHorizontal className="w-4 h-4 text-slate-900 shrink-0" />
              <h2 className="text-base font-extrabold text-slate-950">Filtres</h2>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                · {draftMatchingCount} {draftMatchingCount > 1 ? 'annonces' : 'annonce'}
              </span>
            </div>
            <button
              type="button"
              data-testid="marketplace-mobile-sheet-close-btn"
              aria-label="Fermer les filtres"
              onClick={onClose}
              className="w-8 h-8 rounded-full border border-slate-200 bg-white text-slate-600 hover:text-slate-950 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Filter Sections */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 bg-stone-50/50">
          {/* 1. Marque */}
          <section
            data-testid="marketplace-mobile-brand-section"
            className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Marque</h3>
              {draftBrands.length > 0 && (
                <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                  {draftBrands.length} sélectionnée{draftBrands.length > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {showBrandSearch && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="marketplace-mobile-brand-search-input"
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
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className={showAllBrands || Boolean(brandSearch.trim()) ? 'max-h-48 overflow-y-auto pr-1' : ''}>
              {brandSlice.visibleItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-1">
                  {isGarageScope ? 'Aucune marque disponible.' : 'Aucune marque trouvée.'}
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {brandSlice.visibleItems.map((b) => {
                    const checked = draftBrands.includes(b.value);
                    return (
                      <label
                        key={`mob-brand-${b.value}`}
                        data-testid={`marketplace-mobile-brand-option-${b.value}`}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800"
                      >
                        <StorefrontCheckbox
                          checked={checked}
                          onChange={() => {
                            const nextBrands = toggleSelection(draftBrands, b.value);
                            setDraftModels((prev) =>
                              pruneSelectedModelsForBrandChange(prev, draftBrands, nextBrands)
                            );
                            setDraftBrands(nextBrands);
                          }}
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

            {brandSlice.isCollapsible && (
              <button
                type="button"
                data-testid="marketplace-mobile-brands-toggle-btn"
                onClick={() => setShowAllBrands((prev) => !prev)}
                className="w-full pt-1.5 border-t border-slate-100 text-xs font-semibold text-slate-700 hover:text-slate-950 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>
                  {showAllBrands
                    ? 'Voir moins'
                    : `Voir plus (${brandSlice.hiddenCount})`}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showAllBrands ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </section>

          {/* 2. Modèle */}
          <section
            data-testid="marketplace-mobile-model-section"
            className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">Modèle</h3>
              {draftBrands.length > 0 && (
                <span className="text-[11px] font-medium text-slate-400 truncate">
                  Filtré par marque
                </span>
              )}
            </div>

            {showModelSearch && (
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="marketplace-mobile-model-search-input"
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
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className={showAllModels || Boolean(modelSearch.trim()) ? 'max-h-48 overflow-y-auto pr-1' : ''}>
              {modelSlice.visibleItems.length === 0 ? (
                <p className="text-xs text-slate-500 py-1">Aucun modèle trouvé.</p>
              ) : (
                <div className="grid grid-cols-2 gap-1.5">
                  {modelSlice.visibleItems.map((m) => {
                    const checked = draftModels.includes(m.key);
                    return (
                      <label
                        key={`mob-model-${m.key}`}
                        data-testid={`marketplace-mobile-model-option-${m.key}`}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800"
                      >
                        <StorefrontCheckbox
                          checked={checked}
                          onChange={() =>
                            setDraftModels((prev) => toggleSelection(prev, m.key))
                          }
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

            {modelSlice.isCollapsible && (
              <button
                type="button"
                data-testid="marketplace-mobile-models-toggle-btn"
                onClick={() => setShowAllModels((prev) => !prev)}
                className="w-full pt-1.5 border-t border-slate-100 text-xs font-semibold text-slate-700 hover:text-slate-950 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <span>
                  {showAllModels
                    ? 'Voir moins'
                    : `Voir plus (${modelSlice.hiddenCount})`}
                </span>
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${showAllModels ? 'rotate-180' : ''}`}
                />
              </button>
            )}
          </section>

          {/* 3. Localisation (global marketplace only) */}
          {!isGarageScope && (
            <section className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Localisation</h3>
              {draftLocation ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg bg-[#0f172a] text-white text-xs font-semibold min-w-0 max-w-full">
                      <MapPin className="w-3 h-3 shrink-0" />
                      <span className="truncate">{draftLocation.label}</span>
                      <button
                        type="button"
                        aria-label="Changer de localisation"
                        onClick={() => {
                          setDraftLocation(null);
                          setLocationQuery('');
                          setLocationSuggestions([]);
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
                          htmlFor="marketplace-mobile-radius-slider"
                          className="font-medium text-slate-600"
                        >
                          Dans un rayon de
                        </label>
                        <span className="font-bold text-slate-950 tabular-nums">
                          {formatCityRadiusLabel(draftRadiusKm)}
                        </span>
                      </div>
                      <input
                        id="marketplace-mobile-radius-slider"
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
                      type="text"
                      data-testid="marketplace-mobile-city-input"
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
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {isSearchingLocations && locationSuggestions.length === 0 ? (
                    <div className="py-1.5 text-xs text-slate-500 flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Recherche en cours...</span>
                    </div>
                  ) : locationSuggestions.length > 0 ? (
                    <div className="max-h-44 overflow-y-auto border border-slate-100 rounded-xl divide-y divide-slate-100">
                      {locationSuggestions.map((item) => (
                        <button
                          key={`mob-loc-${item.id}`}
                          type="button"
                          onClick={() => {
                            setDraftLocation(item);
                            setDraftRadiusKm(DEFAULT_CITY_RADIUS_KM);
                            setLocationQuery('');
                            setLocationSuggestions([]);
                          }}
                          className="w-full text-left px-3 py-2 hover:bg-slate-50 transition flex items-center justify-between gap-2 cursor-pointer"
                        >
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
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-700 shrink-0">
                            {item.kind === 'department' ? 'Département' : 'Ville'}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : locationQuery.trim().length >= 2 ? (
                    <p className="text-xs text-slate-500">Aucune ville ou département trouvé.</p>
                  ) : null}
                </div>
              )}
            </section>
          )}

          {/* 4. Prix */}
          <section className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Prix</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="marketplace-mobile-min-price"
                  className="block text-[11px] font-semibold text-slate-500 mb-1"
                >
                  Prix min (€)
                </label>
                <input
                  id="marketplace-mobile-min-price"
                  data-testid="marketplace-mobile-min-price-input"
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
                  htmlFor="marketplace-mobile-max-price"
                  className="block text-[11px] font-semibold text-slate-500 mb-1"
                >
                  Prix max (€)
                </label>
                <input
                  id="marketplace-mobile-max-price"
                  data-testid="marketplace-mobile-max-price-input"
                  type="number"
                  min={0}
                  value={draftMaxPrice}
                  onChange={(e) => setDraftMaxPrice(e.target.value)}
                  placeholder="Max €"
                  className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                />
              </div>
            </div>
          </section>

          {/* 5. Année */}
          <section className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">Année</h3>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label
                  htmlFor="marketplace-mobile-min-year"
                  className="block text-[11px] font-semibold text-slate-500 mb-1"
                >
                  Année min
                </label>
                <input
                  id="marketplace-mobile-min-year"
                  data-testid="marketplace-mobile-min-year-input"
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
                  htmlFor="marketplace-mobile-max-year"
                  className="block text-[11px] font-semibold text-slate-500 mb-1"
                >
                  Année max
                </label>
                <input
                  id="marketplace-mobile-max-year"
                  data-testid="marketplace-mobile-max-year-input"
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
          </section>

          {/* 5b. Kilométrage (garage showroom scope) */}
          {isGarageScope && (
            <section className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Kilométrage</h3>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label
                    htmlFor="marketplace-mobile-min-mileage"
                    className="block text-[11px] font-semibold text-slate-500 mb-1"
                  >
                    Min km
                  </label>
                  <input
                    id="marketplace-mobile-min-mileage"
                    data-testid="marketplace-mobile-min-mileage-input"
                    type="number"
                    min={0}
                    step={5000}
                    value={draftMinMileage}
                    onChange={(e) => setDraftMinMileage(e.target.value)}
                    placeholder="Min km"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="marketplace-mobile-max-mileage"
                    className="block text-[11px] font-semibold text-slate-500 mb-1"
                  >
                    Max km
                  </label>
                  <input
                    id="marketplace-mobile-max-mileage"
                    data-testid="marketplace-mobile-max-mileage-input"
                    type="number"
                    min={0}
                    step={5000}
                    value={draftMaxMileage}
                    onChange={(e) => setDraftMaxMileage(e.target.value)}
                    placeholder="Max km"
                    className="w-full h-9 px-3 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white focus:border-slate-400"
                  />
                </div>
              </div>
            </section>
          )}

          {/* 6. Énergie */}
          <section className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Énergie</h3>
            {fuelOptions.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune énergie disponible.</p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {fuelOptions.map((opt) => {
                  const checked = draftFuels.includes(opt.value);
                  return (
                    <label
                      key={`mob-fuel-${opt.value}`}
                      className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800"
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
                })}
              </div>
            )}
          </section>

          {/* 7. Boîte de vitesse */}
          <section className="bg-white border border-slate-200 rounded-2xl p-3.5 space-y-2">
            <h3 className="text-sm font-bold text-slate-900">Boîte de vitesse</h3>
            {transmissionOptions.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune boîte disponible.</p>
            ) : (
              <div className="grid grid-cols-2 gap-1.5">
                {transmissionOptions.map((opt) => {
                  const checked = draftTransmissions.includes(opt.value);
                  return (
                    <label
                      key={`mob-tx-${opt.value}`}
                      className="flex items-center justify-between gap-1.5 px-2 py-1.5 rounded-lg hover:bg-slate-50 cursor-pointer text-xs text-slate-800"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <StorefrontCheckbox
                          checked={checked}
                          onChange={() =>
                            setDraftTransmissions((prev) => toggleSelection(prev, opt.value))
                          }
                        />
                        <span className="font-medium truncate">{opt.label}</span>
                      </span>
                      <span className="text-slate-400 tabular-nums shrink-0">
                        ({opt.count})
                      </span>
                    </label>
                  );
                })}
              </div>
            )}
          </section>
        </div>

        {/* Sticky Footer: Réinitialiser / Appliquer */}
        <div className="px-4 py-3 border-t border-slate-200 bg-white flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            data-testid="marketplace-mobile-reset-btn"
            onClick={handleResetInsideSheet}
            className="px-4 h-10 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer shrink-0"
          >
            Réinitialiser
          </button>
          <button
            type="button"
            data-testid="marketplace-mobile-apply-btn"
            onClick={handleApplySheet}
            className="flex-1 h-10 px-4 rounded-xl bg-[#0f172a] text-white text-xs font-bold hover:bg-slate-800 transition tabular-nums cursor-pointer"
          >
            Appliquer ({draftMatchingCount})
          </button>
        </div>
      </div>
    </div>
  );
};
