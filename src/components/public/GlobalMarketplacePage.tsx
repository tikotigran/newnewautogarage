import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CarFront,
  Loader2,
  MapPin,
  Search,
  SlidersHorizontal,
  Store,
} from 'lucide-react';
import { PublicVehicleListing } from '../../types/garage';
import { fetchGlobalMarketplaceListings } from '../../services/publicShowroomService';
import {
  filterPublicListings,
  PublicListingSortOrder,
  sortPublicListings,
} from '../../utils/publicShowroomUtils';
import { useI18n } from '../../i18n/I18nContext';
import { getIntlLocale, Language, pickLocalized } from '../../utils/i18nUtils';
import { PublicVehicleModal } from './PublicVehicleModal';

interface GlobalMarketplacePageProps {
  onOpenGarageShowroom: (slug: string) => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
}

const PUBLIC_LANGS: { id: Language; label: string }[] = [
  { id: 'fr', label: 'FR' },
  { id: 'ru', label: 'RU' },
  { id: 'hy', label: 'HY' },
  { id: 'ka', label: 'KA' },
];

export const GlobalMarketplacePage: React.FC<GlobalMarketplacePageProps> = ({
  onOpenGarageShowroom,
  onNavigateWorkspace,
  canReturnToWorkspace = false,
}) => {
  const { lang, setLang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const intlLocale = getIntlLocale(lang);

  const [loading, setLoading] = useState(true);
  const [listings, setListings] = useState<PublicVehicleListing[]>([]);
  const [selectedListing, setSelectedListing] = useState<PublicVehicleListing | null>(null);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});

  // Advanced Marketplace Filters
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('all');
  const [cityOrDept, setCityOrDept] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minYear, setMinYear] = useState('');
  const [fuelFilter, setFuelFilter] = useState('all');
  const [txFilter, setTxFilter] = useState('all');
  const [sortBy, setSortBy] = useState<PublicListingSortOrder>('newest');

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
      minPrice: minPrice ? Number(minPrice) : null,
      maxPrice: maxPrice ? Number(maxPrice) : null,
      minYear: minYear ? Number(minYear) : null,
      fuelType: fuelFilter,
      transmission: txFilter,
    });
    return sortPublicListings(filtered, sortBy);
  }, [
    listings,
    search,
    brandFilter,
    cityOrDept,
    minPrice,
    maxPrice,
    minYear,
    fuelFilter,
    txFilter,
    sortBy,
  ]);

  const resetFilters = () => {
    setSearch('');
    setBrandFilter('all');
    setCityOrDept('');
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
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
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

            <div className="relative">
              <MapPin className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                data-testid="marketplace-city-input"
                value={cityOrDept}
                onChange={(e) => setCityOrDept(e.target.value)}
                placeholder={L(
                  'Ville ou code postal (ex. 69, Lyon)',
                  'Город или индекс (напр. 69, Lyon)',
                  'Քաղաք կամ ինդեքս (օր. Lyon)',
                  'ქალაქი ან კოდი (მაგ. Lyon)'
                )}
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
              />
            </div>

            <select
              aria-label={L('Marque', 'Марка', 'Մակնիշ', 'მარკა')}
              data-testid="marketplace-brand-select"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="h-11 px-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-800 focus:outline-none focus:bg-white"
            >
              <option value="all">{L('Toutes marques', 'Все марки', 'Բոլոր մակնիշները', 'ყველა მარკა')}</option>
              {brands.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={0}
                value={minPrice}
                onChange={(e) => setMinPrice(e.target.value)}
                placeholder={L('Prix min €', 'От €', 'Սկսած €', 'მინ. €')}
                className="w-full h-11 px-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-900 tabular-nums focus:outline-none focus:bg-white"
              />
              <input
                type="number"
                min={0}
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                placeholder={L('Prix max €', 'До €', 'Մինչև €', 'მაქს. €')}
                className="w-full h-11 px-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-900 tabular-nums focus:outline-none focus:bg-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <input
              type="number"
              min={1980}
              max={2035}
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
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
              className="h-10 px-3 rounded-xl border border-stone-200 bg-white text-xs font-semibold text-slate-800 focus:outline-none"
            >
              <option value="newest">{L('Plus récents', 'Сначала новые', 'Նորերը սկզբում', 'უახლესი')}</option>
              <option value="price_asc">{L('Prix croissant', 'Дешевле', 'Գին՝ աճման', 'ფასი ზრდადობით')}</option>
              <option value="price_desc">{L('Prix décroissant', 'Дороже', 'Գին՝ նվազման', 'ფასი კლებადობით')}</option>
              <option value="mileage_asc">{L('Kilométrage croissant', 'Меньше пробег', 'Քիչ վազք', 'ნაკლები გარბენი')}</option>
              <option value="year_desc">{L('Année récente', 'Новее по году', 'Նոր տարեթիվ', 'უახლესი წელი')}</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-700 tabular-nums">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {visibleListings.length}{' '}
              {L('annonce(s) affichée(s)', 'показано объявлений', 'ցուցադրված հայտարարություն', 'ნაჩვენები განცხადება')}
            </span>
            {(search || brandFilter !== 'all' || cityOrDept || minPrice || maxPrice || minYear || fuelFilter !== 'all' || txFilter !== 'all') && (
              <button
                type="button"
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
                'Modifiez vos filtres pour élargir la recherche.',
                'Попробуйте ослабить фильтры цены, города или марки.',
                'Փոխեք ֆիլտրերը՝ ավելի շատ արդյունքներ տեսնելու համար։',
                'შეცვალეთ ფილტრები ძიების გასაფართოებლად.'
              )}
            </p>
          </div>
        ) : (
          <section
            data-testid="marketplace-vehicles-grid"
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {visibleListings.map((item) => {
              const thumb = item.photos?.[0];
              const isBroken = !thumb || failedCards[item.vehicleId];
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
                  key={item.vehicleId}
                  data-testid={`marketplace-vehicle-card-${item.vehicleId}`}
                  onClick={() => setSelectedListing(item)}
                  className="group bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md hover:border-stone-300 transition flex flex-col cursor-pointer"
                >
                  <div className="relative aspect-[4/3] w-full bg-stone-100 overflow-hidden">
                    {!isBroken ? (
                      <img
                        src={thumb}
                        alt={`${item.brand} ${item.model}`}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedCards((prev) => ({ ...prev, [item.vehicleId]: true }))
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

                      {(item.garageCity || item.garagePostalCode) && (
                        <span className="text-slate-500 shrink-0 inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3" />
                          {item.garageCity || item.garagePostalCode}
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

      <PublicVehicleModal
        listing={selectedListing}
        showGarageLink={true}
        onOpenGarageShowroom={(slug) => {
          setSelectedListing(null);
          onOpenGarageShowroom(slug);
        }}
        onClose={() => setSelectedListing(null)}
      />
    </div>
  );
};
