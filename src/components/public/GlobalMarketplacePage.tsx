import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CarFront,
  LocateFixed,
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
  Coordinates,
  DISTANCE_RADIUS_OPTIONS_KM,
  FrenchLocationSuggestion,
  isValidCoordinates,
  reverseGeocodeFrenchLocation,
  searchFrenchLocations,
} from '../../utils/geoUtils';
import { useI18n } from '../../i18n/I18nContext';
import { getIntlLocale, Language, pickLocalized } from '../../utils/i18nUtils';

interface GlobalMarketplacePageProps {
  onSelectVehicle: (listing: PublicVehicleListing) => void;
  onOpenGarageShowroom: (slug: string) => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
}

interface ActiveBuyerLocation extends Coordinates {
  label: string;
}

const PUBLIC_LANGS: { id: Language; label: string }[] = [
  { id: 'fr', label: 'FR' },
  { id: 'ru', label: 'RU' },
  { id: 'hy', label: 'HY' },
  { id: 'ka', label: 'KA' },
];

export const GlobalMarketplacePage: React.FC<GlobalMarketplacePageProps> = ({
  onSelectVehicle,
  onOpenGarageShowroom,
  onNavigateWorkspace,
  canReturnToWorkspace = false,
}) => {
  const { lang, setLang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const intlLocale = getIntlLocale(lang);
  const kmUnit = L('km', 'км', 'կմ', 'კմ');

  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState<PublicVehicleListing[]>([]);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});

  // Advanced Marketplace Filters
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('all');
  const [cityOrDept, setCityOrDept] = useState('');
  const [buyerLocation, setBuyerLocation] = useState<ActiveBuyerLocation | null>(null);
  const [radiusKm, setRadiusKm] = useState<number | null>(null);
  const [locationSuggestions, setLocationSuggestions] = useState<FrenchLocationSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isSearchingLocations, setIsSearchingLocations] = useState(false);
  const [geoLoading, setGeoLoading] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minYear, setMinYear] = useState('');
  const [fuelFilter, setFuelFilter] = useState('all');
  const [txFilter, setTxFilter] = useState('all');
  const [sortBy, setSortBy] = useState<PublicListingSortOrder>('newest');

  const locationBoxRef = useRef<HTMLDivElement | null>(null);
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

  // Debounced French BAN autocomplete search
  useEffect(() => {
    const trimmed = cityOrDept.trim();
    if (buyerLocation && trimmed === buyerLocation.label) {
      setLocationSuggestions([]);
      setIsSearchingLocations(false);
      return;
    }
    if (trimmed.length < 2) {
      setLocationSuggestions([]);
      setIsSearchingLocations(false);
      return;
    }

    const seq = ++searchSeqRef.current;
    setIsSearchingLocations(true);
    const timer = setTimeout(async () => {
      const results = await searchFrenchLocations(trimmed, { limit: 6 });
      if (seq !== searchSeqRef.current) return;
      setLocationSuggestions(results);
      setIsSearchingLocations(false);
      if (results.length > 0) {
        setShowSuggestions(true);
      }
    }, 260);

    return () => clearTimeout(timer);
  }, [cityOrDept, buyerLocation]);

  const handleLocationInputChange = (value: string) => {
    setGeoError(null);
    setCityOrDept(value);
    if (buyerLocation && value !== buyerLocation.label) {
      setBuyerLocation(null);
      if (sortBy === 'distance_asc') {
        setSortBy('newest');
      }
    }
    if (value.trim().length >= 2) {
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
      setLocationSuggestions([]);
    }
  };

  const handleSelectSuggestion = (item: FrenchLocationSuggestion) => {
    const displayLabel = item.postcode
      ? `${item.city} (${item.postcode})`
      : item.label;
    setBuyerLocation({
      label: displayLabel,
      lat: item.lat,
      lng: item.lng,
    });
    setCityOrDept(displayLabel);
    setLocationSuggestions([]);
    setShowSuggestions(false);
    setGeoError(null);
  };

  const handleClearLocation = () => {
    setCityOrDept('');
    setBuyerLocation(null);
    setLocationSuggestions([]);
    setShowSuggestions(false);
    setGeoError(null);
    if (sortBy === 'distance_asc') {
      setSortBy('newest');
    }
  };

  const handleUseMyLocation = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setGeoError(
        L(
          'La géolocalisation n’est pas supportée par votre navigateur.',
          'Геолокация не поддерживается вашим браузером.',
          'Գեոլոկացիան չի աջակցվում ձեր դիտարկիչում։',
          'გეოლოკაცია არ არის მხარდაჭერილი თქვენს ბრაուզերში.'
        )
      );
      return;
    }

    setGeoLoading(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const resolved = await reverseGeocodeFrenchLocation(lat, lng);
        const fallbackLabel = L(
          'Ma position actuelle',
          'Моё местоположение',
          'Իմ գտնվելու վայրը',
          'ჩემი მდებარეობა'
        );
        const displayLabel = resolved?.city
          ? resolved.postcode
            ? `${resolved.city} (${resolved.postcode})`
            : resolved.city
          : resolved?.label || fallbackLabel;

        setBuyerLocation({ label: displayLabel, lat, lng });
        setCityOrDept(displayLabel);
        setShowSuggestions(false);
        setLocationSuggestions([]);
        setGeoLoading(false);
      },
      (err) => {
        setGeoLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            L(
              'Accès à la position refusé. Saisissez une ville ou un code postal.',
              'Доступ к геолокации запрещён. Введите город или индекс вручную.',
              'Դիրքի հասանելիությունը մերժված է։ Մուտքագրեք քաղաք կամ ինդեքս։',
              'მდებარეობაზე წვდომა უარყოფილია. შეიყვანეთ ქალაქი ან კოდი.'
            )
          );
        } else {
          setGeoError(
            L(
              'Impossible de déterminer votre position pour le moment.',
              'Не удалось определить местоположение. Попробуйте ввести город.',
              'Հնարավոր չեղավ որոշել դիրքը։ Մուտքագրեք քաղաք կամ ինդեքս։',
              'მდებარეობის განსაზღვრა ვერ მოხერხდა. შეიყვანეთ ქალაქი.'
            )
          );
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 60000 }
    );
  };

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
      cityOrDept,
      buyerLocation,
      radiusKm,
      minPrice: minPrice ? Number(minPrice) : null,
      maxPrice: maxPrice ? Number(maxPrice) : null,
      minYear: minYear ? Number(minYear) : null,
      fuelType: fuelFilter,
      transmission: txFilter,
    });
    return sortPublicListings(filtered, sortBy, buyerLocation);
  }, [
    listings,
    search,
    brandFilter,
    cityOrDept,
    buyerLocation,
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
      cityOrDept ||
      buyerLocation ||
      radiusKm !== null ||
      minPrice ||
      maxPrice ||
      minYear ||
      fuelFilter !== 'all' ||
      txFilter !== 'all'
  );

  const resetFilters = () => {
    setSearch('');
    setBrandFilter('all');
    setCityOrDept('');
    setBuyerLocation(null);
    setRadiusKm(null);
    setLocationSuggestions([]);
    setShowSuggestions(false);
    setGeoError(null);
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
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#0f172a] text-white flex items-center justify-center shrink-0">
              <CarFront className="w-5 h-5" />
            </div>
            <span className="font-bold text-sm sm:text-base tracking-tight text-slate-900 truncate whitespace-nowrap">
              {L('Catalogue Auto Pro', 'Каталог авто от гаражей', 'Ավտոսրահների կատալոգ', 'გარაჟების კატალოგი')}
            </span>
          </div>

          <div className="flex items-center gap-4 sm:gap-6 shrink-0">
            {canReturnToWorkspace && onNavigateWorkspace && (
              <button
                type="button"
                data-testid="marketplace-back-workspace-btn"
                onClick={onNavigateWorkspace}
                className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{L('Mon espace garage', 'В кабинет гаража', 'Իմ գրասենյակ', 'კაბინეტში დაბრუნება')}</span>
              </button>
            )}

            <div className="flex items-center border border-stone-200 rounded-lg p-0.5 bg-stone-50">
              {PUBLIC_LANGS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setLang(item.id)}
                  className={`px-2 py-1 text-[11px] font-bold rounded-md transition cursor-pointer ${
                    lang === item.id
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Editorial Header */}
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500 tabular-nums">
            <span>
              {listings.length}{' '}
              {L('véhicule(s) disponibles', 'автомобилей в продаже', 'մեքենա վաճառքում', 'ავტომობილი გაყიდვაში')}
            </span>
            <span>·</span>
            <span>
              {uniqueGaragesCount}{' '}
              {L('garage(s) partenaires', 'подключённых гаражей', 'գործընկեր ավտոսրահ', 'პარტნიორი გარაჟი')}
            </span>
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
            {L(
              'Véhicules d’occasion sélectionnés par nos garages',
              'Проверенные автомобили от подключённых гаражей',
              'Ստուգված ավտոմեքենաներ գործընկեր ավտոսրահներից',
              'შემოწმებული ავტომობილები პარტნიორი გარაჟებისგან'
            )}
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            {L(
              'Comparez les offres multi-garages, filtrez par ville ou budget et contactez directement le vendeur.',
              'Сравнивайте предложения разных гаражей, фильтруйте по городу, бюджету и связывайтесь с продавцом напрямую.',
              'Համեմատեք տարբեր ավտոսրահների առաջարկները, զտեք ըստ քաղաքի կամ բյուջեի և կապվեք անմիջապես վաճառողի հետ։',
              'შეადარეთ სხვადასხვა გარაჟის შეთავაზებები, გაფილტრეთ ქალაქით ან ბიუჯეტით და დაუკავშირდით გამყიდველს პირდაპირ.'
            )}
          </p>
        </section>

        {/* Advanced Marketplace Filters */}
        <section className="bg-white border border-stone-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="relative md:col-span-4">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                aria-label={L(
                  'Rechercher un véhicule',
                  'Поиск автомобиля',
                  'Ավտոմեքենայի որոնում',
                  'ავტომობილის ძებნა'
                )}
                data-testid="marketplace-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={L(
                  'Marque, modèle, garage...',
                  'Марка, модель, гараж...',
                  'Մակնիշ, մոդել, սրահ...',
                  'მარკა, მოდელი, გარაჟი...'
                )}
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
              />
            </div>

            <div ref={locationBoxRef} className="relative md:col-span-5 flex items-center gap-2">
              <div className="relative flex-1 min-w-0">
                <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  role="combobox"
                  aria-expanded={showSuggestions && locationSuggestions.length > 0}
                  aria-autocomplete="list"
                  aria-label={L(
                    'Ville ou code postal',
                    'Город или индекс',
                    'Քաղաք կամ ինդեքս',
                    'ქალაქი ან საფოსტო კოდი'
                  )}
                  data-testid="marketplace-city-input"
                  value={cityOrDept}
                  onFocus={() => {
                    if (locationSuggestions.length > 0) {
                      setShowSuggestions(true);
                    }
                  }}
                  onChange={(e) => handleLocationInputChange(e.target.value)}
                  placeholder={L(
                    'Ville ou code postal (ex. 35000, Lyon)',
                    'Город или индекс (напр. 35000, Lyon)',
                    'Քաղաք կամ ինդեքս (օր. 35000, Lyon)',
                    'ქალაქი ან კოდი (მაგ. 35000, Lyon)'
                  )}
                  className="w-full h-11 pl-10 pr-9 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
                />
                {(cityOrDept || buyerLocation) && (
                  <button
                    type="button"
                    data-testid="marketplace-location-clear-btn"
                    aria-label={L('Effacer le lieu', 'Очистить город', 'Մաքրել քաղաքը', 'მდებარეობის გასუფთავება')}
                    onClick={handleClearLocation}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-stone-200/70 transition cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}

                {showSuggestions && (isSearchingLocations || locationSuggestions.length > 0) && (
                  <div
                    role="listbox"
                    data-testid="marketplace-location-suggestions"
                    className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-stone-200 rounded-xl shadow-lg overflow-hidden max-h-64 overflow-y-auto"
                  >
                    {isSearchingLocations && locationSuggestions.length === 0 ? (
                      <div className="px-3.5 py-2.5 text-xs text-slate-500 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>
                          {L(
                            'Recherche de communes...',
                            'Поиск города...',
                            'Որոնում...',
                            'ძებნა...'
                          )}
                        </span>
                      </div>
                    ) : (
                      locationSuggestions.map((item) => (
                        <button
                          key={`${item.city}-${item.postcode}-${item.lat}-${item.lng}`}
                          type="button"
                          role="option"
                          aria-selected={false}
                          onMouseDown={(e) => {
                            e.preventDefault();
                            handleSelectSuggestion(item);
                          }}
                          className="w-full text-left px-3.5 py-2.5 hover:bg-stone-50 border-b border-stone-100 last:border-b-0 transition flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {item.city}
                              {item.postcode ? ` (${item.postcode})` : ''}
                            </div>
                            {item.context && (
                              <div className="text-[11px] text-slate-500 truncate">
                                {item.context}
                              </div>
                            )}
                          </div>
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>

              <button
                type="button"
                data-testid="marketplace-geolocation-btn"
                onClick={handleUseMyLocation}
                disabled={geoLoading}
                title={L(
                  'Utiliser ma position actuelle',
                  'Определить моё местоположение',
                  'Իմ դիրքը',
                  'ჩემი მდებარეობა'
                )}
                className="h-11 px-3 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-xs font-semibold text-slate-700 hover:text-slate-950 transition inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer disabled:opacity-60"
              >
                {geoLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin text-slate-600" />
                ) : (
                  <LocateFixed className="w-4 h-4 text-slate-600" />
                )}
                <span className="hidden sm:inline">
                  {L('Ma position', 'Моё местоположение', 'Իմ դիրքը', 'ჩემი მდებარეობა')}
                </span>
              </button>
            </div>

            <div className="md:col-span-3">
              <select
                aria-label={L('Rayon de recherche', 'Радиус поиска', 'Որոնման շառավիղ', 'ძებნის რადიუსი')}
                data-testid="marketplace-radius-select"
                value={radiusKm === null ? 'all' : String(radiusKm)}
                onChange={(e) => {
                  const val = e.target.value;
                  setRadiusKm(val === 'all' ? null : Number(val));
                }}
                className="w-full h-11 px-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-800 font-medium focus:outline-none focus:bg-white focus:border-slate-400"
              >
                <option value="all">
                  {L('Toute la France', 'Вся Франция', 'Ամբողջ Ֆրանսիան', 'მთელი საფրանგეთი')}
                </option>
                {DISTANCE_RADIUS_OPTIONS_KM.map((km) => (
                  <option key={km} value={String(km)}>
                    {km} {kmUnit}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <select
              aria-label={L('Marque', 'Марка', 'Մակնիշ', 'მარკა')}
              data-testid="marketplace-brand-select"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-800 focus:outline-none focus:bg-white"
            >
              <option value="all">{L('Toutes marques', 'Все марки', 'Բոլոր մակնիշները', 'ყველა მარკა')}</option>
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
                aria-label={L('Prix minimum', 'Цена от', 'Նվազագույն գին', 'მინიმალური ფასი')}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={L('Min €', 'От €', 'Սկս. €', 'მინ. €')}
                className="w-full h-10 px-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white"
              />
              <input
                type="number"
                min={0}
                aria-label={L('Prix maximum', 'Цена до', 'Առավելագույն գին', 'მაქსიმალური ფასი')}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={L('Max €', 'До €', 'Մինչև €', 'მაქს. €')}
                className="w-full h-10 px-2.5 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white"
              />
            </div>

            <input
              type="number"
              min={1980}
              max={2035}
              aria-label={L('Année minimum', 'Год от', 'Տարեթիվ սկսած', 'წელი -დან')}
              value={minYear}
              onChange={(e) => setMinYear(e.target.value)}
              placeholder={L('Année min (ex. 2019)', 'Год от (напр. 2019)', 'Տարեթիվ սկսած', 'წელი -დან')}
              className="h-10 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-900 tabular-nums focus:outline-none focus:bg-white"
            />

            <select
              aria-label={L('Carburant', 'Топливо', 'Վառելիք', 'საწვავი')}
              value={fuelFilter}
              onChange={(e) => setFuelFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-800 focus:outline-none focus:bg-white"
            >
              <option value="all">{L('Tous carburants', 'Любое топливо', 'Բոլոր վառելիքները', 'ნებისმიერი საწვავი')}</option>
              {fuels.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>

            <select
              aria-label={L('Boîte', 'КПП', 'Փոխանցումատուփ', 'კოლოფი')}
              value={txFilter}
              onChange={(e) => setTxFilter(e.target.value)}
              className="h-10 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs text-slate-800 focus:outline-none focus:bg-white"
            >
              <option value="all">{L('Toutes boîtes', 'Любая КПП', 'Բոլոր տուփերը', 'ყველა კოლოფი')}</option>
              {transmissions.map((tx) => (
                <option key={tx} value={tx}>
                  {tx}
                </option>
              ))}
            </select>

            <select
              aria-label={L('Trier', 'Сортировка', 'Տեսակավորում', 'დალაგება')}
              data-testid="marketplace-sort-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
              className="h-10 px-3 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none"
            >
              <option value="newest">{L('Plus récents', 'Сначала новые', 'Նորերը սկզբում', 'უახლესი')}</option>
              {buyerLocation && (
                <option value="distance_asc">
                  {L('Plus proches d’abord', 'Сначала ближайшие', 'Առաջինը մոտակա', 'ჯერ უახლოესი')}
                </option>
              )}
              <option value="price_asc">{L('Prix croissant', 'Дешевле', 'Գին՝ աճման', 'ფასი ზრდადობით')}</option>
              <option value="price_desc">{L('Prix décroissant', 'Дороже', 'Գին՝ նվազման', 'ფასი კლებადობით')}</option>
              <option value="mileage_asc">{L('Kilométrage croissant', 'Меньше пробег', 'Քիչ վազք', 'ნაკლები გარბენი')}</option>
              <option value="year_desc">{L('Année récente', 'Новее по году', 'Նոր տարեթիվ', 'უახლესი წელი')}</option>
            </select>
          </div>

          {radiusKm !== null && !buyerLocation && (
            <p
              data-testid="marketplace-radius-hint"
              className="text-xs text-amber-700 bg-amber-50 border border-amber-200/80 rounded-lg px-3 py-2"
            >
              {L(
                'Sélectionnez une ville ou un code postal dans la liste, ou cliquez sur « Ma position », pour appliquer le filtre par rayon.',
                'Выберите город или индекс из подсказок либо нажмите «Моё местоположение», чтобы применить фильтр по расстоянию.',
                'Ընտրեք քաղաք/ինդեքս ցանկից կամ սեղմեք «Իմ դիրքը»՝ շառավղով զտումը կիրառելու համար։',
                'აირჩიეთ ქალაქი/კოდი სიიდან ან დააჭირეთ «ჩემი მდებარეობა» მანძილით ფილტრაციისთვის.'
              )}
            </p>
          )}

          {geoError && (
            <p
              data-testid="marketplace-geo-error"
              className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2"
            >
              {geoError}
            </p>
          )}

          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 tabular-nums">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {visibleListings.length}{' '}
              {L('annonce(s) affichée(s)', 'показано объявлений', 'ցուցադրված հայտարարություն', 'ნაჩვენები განცხადება')}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                data-testid="marketplace-reset-filters-btn"
                onClick={resetFilters}
                className="font-semibold text-slate-700 hover:text-slate-950 underline cursor-pointer"
              >
                {L('Réinitialiser les filtres', 'Сбросить фильтры', 'Մաքրել ֆիլտրերը', 'ფილტრების განულება')}
              </button>
            )}
          </div>
        </section>

        {/* Results Grid */}
        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-slate-600 mb-3" />
            <p className="text-sm text-slate-500">
              {L('Chargement du catalogue...', 'Загрузка предложений...', 'Բեռնվում է կատալոգը...', 'კატალოგი იტვირთება...')}
            </p>
          </div>
        ) : visibleListings.length === 0 ? (
          <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-2">
            <p className="text-base font-bold text-slate-900">
              {L(
                'Aucun véhicule trouvé',
                'Автомобили по вашему запросу не найдены',
                'Հարցմանը համապատասխան մեքենա չգտնվեց',
                'თქვენი მოთხოვნით ავტომობილი ვერ მოიძებნა'
              )}
            </p>
            <p className="text-sm text-slate-500">
              {L(
                'Modifiez vos filtres ou élargissez le rayon de recherche.',
                'Попробуйте ослабить фильтры цены, марки или увеличить радиус поиска.',
                'Փոխեք ֆիլտրերը կամ մեծացրեք որոնման շառավիղը։',
                'შეცვალეთ ფილტრები ან გაზარდეთ ძებნის რადიუსი.'
              )}
            </p>
          </div>
        ) : (
          <section
            data-testid="marketplace-vehicles-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {visibleListings.map((item) => {
              const listingId = getPublicListingId(item);
              const thumb = item.photos?.[0];
              const isBroken = !thumb || failedCards[listingId];
              const distanceKm =
                buyerLocation && isValidCoordinates(item.lat, item.lng)
                  ? calculateDistanceKm(
                      buyerLocation.lat,
                      buyerLocation.lng,
                      item.lat!,
                      item.lng!
                    )
                  : null;
              const specsSummary = [
                item.year,
                `${item.mileage.toLocaleString(intlLocale)} km`,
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
                        <CarFront className="w-12 h-12 stroke-[1.5]" />
                        <span className="text-xs font-medium text-slate-500">
                          {item.brand} {item.model}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-3">
                        <h2 className="text-lg font-bold text-slate-900 leading-snug">
                          {item.brand} {item.model}
                        </h2>
                        <span className="text-lg font-extrabold text-slate-950 tabular-nums shrink-0">
                          {item.sellingPrice > 0
                            ? `${item.sellingPrice.toLocaleString(intlLocale)} €`
                            : '—'}
                        </span>
                      </div>

                      {item.commercialDesignation && (
                        <p className="text-xs font-medium text-slate-600 truncate">
                          {item.commercialDesignation}
                        </p>
                      )}

                      <p className="text-xs text-slate-500 tabular-nums pt-1">
                        {specsSummary}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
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
                            distanceKm !== null ? `${distanceKm} ${kmUnit}` : null,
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
