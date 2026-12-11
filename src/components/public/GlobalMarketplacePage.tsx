import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CarFront,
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
  filterPublicListings,
  getPublicListingId,
  PublicListingSortOrder,
  sortPublicListings,
} from '../../utils/publicShowroomUtils';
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
  searchFrenchLocationsAndDepartments,
} from '../../utils/geoUtils';

interface GlobalMarketplacePageProps {
  onSelectVehicle: (listing: PublicVehicleListing) => void;
  onOpenGarageShowroom: (slug: string) => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
}

export const GlobalMarketplacePage: React.FC<GlobalMarketplacePageProps> = ({
  onSelectVehicle,
  onOpenGarageShowroom,
}) => {
  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState<PublicVehicleListing[]>([]);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});

  // Advanced Marketplace Filters (Leboncoin / La Centrale location + radius slider)
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('all');
  const [locationQuery, setLocationQuery] = useState('');
  const [selectedLocation, setSelectedLocation] = useState<FrenchUnifiedSuggestion | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(DEFAULT_CITY_RADIUS_KM);
  const [locationSuggestions, setLocationSuggestions] = useState<FrenchUnifiedSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearchingLocations, setIsSearchingLocations] = useState(false);

  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minYear, setMinYear] = useState('');
  const [fuelFilter, setFuelFilter] = useState('all');
  const [txFilter, setTxFilter] = useState('all');
  const [sortBy, setSortBy] = useState<PublicListingSortOrder>('newest');

  const locationBoxRef = useRef<HTMLDivElement | null>(null);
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

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        locationBoxRef.current &&
        !locationBoxRef.current.contains(event.target as Node)
      ) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Debounced unified French autocomplete (geo.api.gouv.fr/departements + api-adresse.data.gouv.fr)
  useEffect(() => {
    if (selectedLocation) {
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
      if (results.length > 0) {
        setShowSuggestions(true);
      }
    }, 240);

    return () => clearTimeout(timer);
  }, [locationQuery, selectedLocation]);

  const handleLocationInputChange = (value: string) => {
    setLocationQuery(value);
    if (value.trim().length >= 2) {
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
      setLocationSuggestions([]);
    }
  };

  const handleSelectSuggestion = (item: FrenchUnifiedSuggestion) => {
    setSelectedLocation(item);
    setLocationQuery(item.label);
    if (item.kind === 'city') {
      setRadiusKm(DEFAULT_CITY_RADIUS_KM);
    } else if (sortBy === 'distance_asc') {
      setSortBy('newest');
    }
    setLocationSuggestions([]);
    setShowSuggestions(false);
  };

  const handleClearLocation = () => {
    setSelectedLocation(null);
    setLocationQuery('');
    setRadiusKm(DEFAULT_CITY_RADIUS_KM);
    setLocationSuggestions([]);
    setShowSuggestions(false);
    if (sortBy === 'distance_asc') {
      setSortBy('newest');
    }
    window.setTimeout(() => {
      locationInputRef.current?.focus();
    }, 0);
  };

  const buyerCoords: Coordinates | null = useMemo(
    () =>
      selectedLocation?.kind === 'city'
        ? { lat: selectedLocation.lat, lng: selectedLocation.lng }
        : null,
    [selectedLocation]
  );

  const brands = useMemo(
    () => Array.from(new Set(listings.map((l) => l.brand).filter(Boolean))).sort(),
    [listings]
  );
  const fuels = useMemo(
    () => Array.from(new Set(listings.map((l) => l.fuelType).filter(Boolean))).sort(),
    [listings]
  );
  const transmissions = useMemo(
    () => Array.from(new Set(listings.map((l) => l.transmission).filter(Boolean))).sort(),
    [listings]
  );
  const uniqueGaragesCount = useMemo(
    () => new Set(listings.map((l) => l.garageSlug)).size,
    [listings]
  );

  const visibleListings = useMemo(() => {
    const filtered = filterPublicListings(listings, {
      search,
      brand: brandFilter,
      departmentCode:
        selectedLocation?.kind === 'department' ? selectedLocation.departmentCode : null,
      buyerLocation: buyerCoords,
      buyerCity: selectedLocation?.kind === 'city' ? selectedLocation.city : null,
      radiusKm: selectedLocation?.kind === 'city' ? radiusKm : null,
      minPrice: minPrice ? Number(minPrice) : null,
      maxPrice: maxPrice ? Number(maxPrice) : null,
      minYear: minYear ? Number(minYear) : null,
      fuelType: fuelFilter,
      transmission: txFilter,
    });
    return sortPublicListings(filtered, sortBy, buyerCoords);
  }, [
    listings,
    search,
    brandFilter,
    selectedLocation,
    buyerCoords,
    radiusKm,
    minPrice,
    maxPrice,
    minYear,
    fuelFilter,
    txFilter,
    sortBy,
  ]);

  const hasActiveFilters = Boolean(
    search ||
      brandFilter !== 'all' ||
      selectedLocation !== null ||
      minPrice ||
      maxPrice ||
      minYear ||
      fuelFilter !== 'all' ||
      txFilter !== 'all'
  );

  const resetFilters = () => {
    setSearch('');
    setBrandFilter('all');
    setSelectedLocation(null);
    setLocationQuery('');
    setRadiusKm(DEFAULT_CITY_RADIUS_KM);
    setLocationSuggestions([]);
    setShowSuggestions(false);
    setMinPrice('');
    setMaxPrice('');
    setMinYear('');
    setFuelFilter('all');
    setTxFilter('all');
    setSortBy('newest');
  };

  return (
    <div
      data-testid="global-marketplace-page"
      className="public-storefront-root min-h-screen bg-stone-50 text-slate-900 flex flex-col"
    >
      {/* Clean Public Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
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

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-4 sm:space-y-5">
        {/* Editorial Header */}
        <section className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 tabular-nums">
            <span>
              {listings.length} {listings.length > 1 ? 'véhicules disponibles' : 'véhicule disponible'}
            </span>
            <span>·</span>
            <span>
              {uniqueGaragesCount} {uniqueGaragesCount > 1 ? 'garages partenaires' : 'garage partenaire'}
            </span>
          </div>
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
            Véhicules d’occasion sélectionnés par nos garages
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 max-w-3xl">
            Comparez les offres multi-garages, filtrez par ville, rayon ou budget et contactez directement le vendeur.
          </p>
        </section>

        {/* Advanced Marketplace Filters */}
        <section className="bg-white border border-stone-200 rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-2.5">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-start">
            <div className="relative md:col-span-6">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label="Rechercher un véhicule"
                data-testid="marketplace-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Marque, modèle, garage..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-stone-200 bg-stone-50 text-xs sm:text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
              />
            </div>

            <div ref={locationBoxRef} className="relative md:col-span-6 space-y-2">
              {selectedLocation ? (
                <div className="h-9 px-2.5 rounded-xl border border-slate-300 bg-white flex items-center justify-between gap-2">
                  <span
                    data-testid="marketplace-location-chip"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0f172a] text-white text-xs font-semibold min-w-0"
                  >
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{selectedLocation.label}</span>
                    <button
                      type="button"
                      data-testid="marketplace-location-clear-btn"
                      aria-label="Effacer la localisation"
                      onClick={handleClearLocation}
                      className="ml-0.5 p-0.5 rounded hover:bg-white/20 transition cursor-pointer shrink-0"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 shrink-0">
                    {selectedLocation.kind === 'department' ? 'Département' : 'Ville'}
                  </span>
                </div>
              ) : (
                <div className="relative">
                  <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={locationInputRef}
                    type="text"
                    role="combobox"
                    aria-expanded={showSuggestions && locationSuggestions.length > 0}
                    aria-autocomplete="list"
                    aria-label="Ville, code postal ou département"
                    data-testid="marketplace-city-input"
                    value={locationQuery}
                    onFocus={() => {
                      if (locationSuggestions.length > 0) {
                        setShowSuggestions(true);
                      }
                    }}
                    onChange={(e) => handleLocationInputChange(e.target.value)}
                    placeholder="Ville, code postal ou département (ex. 35, Rennes)..."
                    className="w-full h-9 pl-9 pr-8 rounded-xl border border-stone-200 bg-stone-50 text-xs sm:text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
                  />
                  {locationQuery && (
                    <button
                      type="button"
                      data-testid="marketplace-location-clear-btn"
                      aria-label="Effacer la saisie"
                      onClick={handleClearLocation}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-stone-200/70 transition cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {showSuggestions && (isSearchingLocations || locationSuggestions.length > 0) && (
                    <div
                      role="listbox"
                      data-testid="marketplace-location-suggestions"
                      className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-stone-200 rounded-xl shadow-lg overflow-hidden max-h-72 overflow-y-auto"
                    >
                      {isSearchingLocations && locationSuggestions.length === 0 ? (
                        <div className="px-3.5 py-2.5 text-xs text-slate-500 flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Recherche de villes et départements...</span>
                        </div>
                      ) : (
                        locationSuggestions.map((item) => (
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
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSuggestion(item);
                            }}
                            className="w-full text-left px-3.5 py-2 hover:bg-stone-50 border-b border-stone-100 last:border-b-0 transition flex items-center justify-between gap-2.5 cursor-pointer"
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
                        ))
                      )}
                    </div>
                  )}
                </div>
              )}

              {selectedLocation?.kind === 'city' && (
                <div
                  data-testid="marketplace-radius-slider-container"
                  className="px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 space-y-1"
                >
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
                      {formatCityRadiusLabel(radiusKm)}
                    </span>
                  </div>
                  <input
                    id="marketplace-radius-slider"
                    data-testid="marketplace-radius-slider"
                    type="range"
                    min={MIN_CITY_RADIUS_KM}
                    max={MAX_CITY_RADIUS_KM}
                    step={CITY_RADIUS_STEP_KM}
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(Number(e.target.value))}
                    className="w-full h-1.5 accent-[#0f172a] cursor-pointer"
                  />
                  <div className="flex items-center justify-between text-[10px] text-slate-400 tabular-nums">
                    <span>0 km</span>
                    <span>50 km</span>
                    <span>100 km</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <select
              aria-label="Marque"
              data-testid="marketplace-brand-select"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-800 focus:outline-none focus:bg-white"
            >
              <option value="all">Toutes marques</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={0}
                aria-label="Prix minimum"
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder="Min €"
                className="w-full h-9 px-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white"
              />
              <input
                type="number"
                min={0}
                aria-label="Prix maximum"
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder="Max €"
                className="w-full h-9 px-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white"
              />
            </div>

            <input
              type="number"
              min={1980}
              max={2035}
              aria-label="Année minimum"
              value={minYear}
              onChange={(e) => setMinYear(e.target.value)}
              placeholder="Année min (ex. 2019)"
              className="h-9 px-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white"
            />

            <select
              aria-label="Énergie"
              value={fuelFilter}
              onChange={(e) => setFuelFilter(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-800 focus:outline-none focus:bg-white"
            >
              <option value="all">Toutes énergies</option>
              {fuels.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            <select
              aria-label="Boîte"
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value)}
              className="h-9 px-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-800 focus:outline-none focus:bg-white"
            >
              <option value="all">Toutes boîtes</option>
              {transmissions.map((tx) => (
                <option key={tx} value={tx}>
                  {tx}
                </option>
              ))}
            </select>

            <select
              aria-label="Trier"
              data-testid="marketplace-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
              className="h-9 px-2.5 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none"
            >
              <option value="newest">Plus récents</option>
              {buyerCoords && <option value="distance_asc">Plus proches d’abord</option>}
              <option value="price_asc">Prix croissant</option>
              <option value="price_desc">Prix décroissant</option>
              <option value="mileage_asc">Kilométrage croissant</option>
              <option value="year_desc">Année récente</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-0.5">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 tabular-nums">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {visibleListings.length} {visibleListings.length > 1 ? 'annonces affichées' : 'annonce affichée'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                data-testid="marketplace-reset-filters-btn"
                onClick={resetFilters}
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
              Modifiez vos filtres ou élargissez le rayon de recherche.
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
                        <h2 className="text-base font-bold text-slate-900 leading-snug">
                          {item.brand} {item.model}
                        </h2>
                        <span className="text-base font-extrabold text-slate-950 tabular-nums shrink-0">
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

                      <p className="text-xs text-slate-500 tabular-nums pt-0.5">
                        {specsSummary}
                      </p>
                    </div>

                    <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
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
    </div>
  );
};
