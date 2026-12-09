import React, { useEffect, useMemo, useState } from 'react';
import {
  CarFront,
  Globe,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  SlidersHorizontal,
  ArrowLeft,
} from 'lucide-react';
import { PublicGarageProfile, PublicVehicleListing } from '../../types/garage';
import {
  fetchPublicGarageBySlug,
  fetchPublicListingsForGarage,
} from '../../services/publicShowroomService';
import {
  filterPublicListings,
  normalizeWhatsappHref,
  PublicListingSortOrder,
  sortPublicListings,
} from '../../utils/publicShowroomUtils';
import { useI18n } from '../../i18n/I18nContext';
import { getIntlLocale, Language, pickLocalized } from '../../utils/i18nUtils';
import { PublicVehicleModal } from './PublicVehicleModal';

interface PublicGarageShowroomProps {
  slug: string;
  onNavigateMarketplace: () => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
}

const PUBLIC_LANGS: { id: Language; label: string }[] = [
  { id: 'fr', label: 'FR' },
  { id: 'ru', label: 'RU' },
  { id: 'hy', label: 'HY' },
  { id: 'ka', label: 'KA' },
];

export const PublicGarageShowroom: React.FC<PublicGarageShowroomProps> = ({
  slug,
  onNavigateMarketplace,
  onNavigateWorkspace,
  canReturnToWorkspace = false,
}) => {
  const { lang, setLang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const intlLocale = getIntlLocale(lang);

  const [loading, setLoading] = useState(true);
  const [garage, setGarage] = useState<PublicGarageProfile | null>(null);
  const [listings, setListings] = useState<PublicVehicleListing[]>([]);
  const [selectedListing, setSelectedListing] = useState<PublicVehicleListing | null>(null);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});

  // Filters & sorting
  const [search, setSearch] = useState('');
  const [brandFilter, setBrandFilter] = useState('all');
  const [fuelFilter, setFuelFilter] = useState('all');
  const [txFilter, setTxFilter] = useState('all');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [sortBy, setSortBy] = useState<PublicListingSortOrder>('newest');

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

  const visibleListings = useMemo(() => {
    const filtered = filterPublicListings(listings, {
      search,
      brand: brandFilter,
      fuelType: fuelFilter,
      transmission: txFilter,
      maxPrice: maxPrice ? Number(maxPrice) : null,
    });
    return sortPublicListings(filtered, sortBy);
  }, [listings, search, brandFilter, fuelFilter, txFilter, maxPrice, sortBy]);

  const accentColor = garage?.accentColor || '#1E3A5F';
  const whatsappHref = normalizeWhatsappHref(garage?.whatsapp || garage?.phone);

  return (
    <div
      data-testid="public-garage-showroom-page"
      className="public-storefront-root min-h-screen bg-stone-50 text-slate-900 flex flex-col"
    >
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
          <div className="flex items-center gap-3 min-w-0">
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
                <CarFront className="w-5 h-5" />
              </div>
            )}
            <span className="font-bold text-sm sm:text-base tracking-tight text-slate-900 truncate whitespace-nowrap">
              {garage?.title || slug}
            </span>
          </div>

          <nav className="flex items-center gap-4 sm:gap-6 shrink-0">
            <button
              type="button"
              data-testid="showroom-to-catalogue-btn"
              onClick={onNavigateMarketplace}
              className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <Globe className="w-4 h-4 text-slate-500" />
              <span>{L('Catalogue global', 'Общий каталог', 'Ընդհանուր կատալոգ', 'საერთო კატალოგი')}</span>
            </button>

            {canReturnToWorkspace && onNavigateWorkspace && (
              <button
                type="button"
                data-testid="showroom-back-workspace-btn"
                onClick={onNavigateWorkspace}
                className="text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-950 transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[40px]"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{L('Mon espace', 'В кабинет', 'Իմ գրասենյակ', 'კაბინეტი')}</span>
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
          </nav>
        </div>
      </header>

      {loading ? (
        <main className="flex-1 flex flex-col items-center justify-center py-24 px-4">
          <Loader2 className="w-8 h-8 animate-spin text-slate-600 mb-3" />
          <p className="text-sm text-slate-500">
            {L('Chargement de la vitrine...', 'Загрузка витрины гаража...', 'Բեռնվում է...', 'ვიტრინა იტვირთება...')}
          </p>
        </main>
      ) : !garage || !garage.enabled ? (
        <main
          data-testid="showroom-unavailable-state"
          className="flex-1 flex items-center justify-center px-4 py-20"
        >
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center shadow-sm space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-stone-100 text-slate-500 flex items-center justify-center mx-auto">
              <CarFront className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {L(
                'Vitrine indisponible ou introuvable',
                'Витрина не найдена или временно отключена',
                'Ցուցափեղկը հասանելի չէ կամ գտնված չէ',
                'ვიტრინა მიუწვდომელია ან ვერ მოიძებნა'
              )}
            </h1>
            <p className="text-sm text-slate-600">
              {L(
                'Ce garage n’a pas encore activé sa vitrine publique ou l’adresse est incorrecte.',
                'Этот гараж пока не открыл публичный каталог или адрес ссылки неактуален.',
                'Այս ավտոսրահը դեռ չի ակտիվացրել իր հանրային ցուցափեղկը։',
                'ამ გარაჟს ჯერ არ აქვს ჩართული საჯარო ვიტრინა ან ბმული არასწორია.'
              )}
            </p>
            <button
              type="button"
              onClick={onNavigateMarketplace}
              className="w-full h-11 px-5 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-sm font-bold transition cursor-pointer"
            >
              {L('Explorer tout le catalogue', 'Перейти в общий каталог', 'Բացել ընդհանուր կատալոգը', 'საერთო კატალოგში გადასვლა')}
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
          {/* Editorial Garage Hero */}
          <section className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
              <div className="space-y-2.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                  <span>{L('Vitrine officielle', 'Официальная витрина', 'Պաշտոնական ցուցափեղկ', 'ოფიციალური ვიტრინა')}</span>
                  {(garage.city || garage.postalCode) && (
                    <>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 text-slate-700">
                        <MapPin className="w-3.5 h-3.5" />
                        {[garage.postalCode, garage.city].filter(Boolean).join(' ')}
                      </span>
                    </>
                  )}
                  <span>·</span>
                  <span className="tabular-nums text-slate-700">
                    {listings.length}{' '}
                    {L('véhicule(s) en stock', 'авто в наличии', 'մեքենա առկա է', 'ავტომობილი გაყიდვაში')}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
                  {garage.title}
                </h1>

                {garage.description && (
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    {garage.description}
                  </p>
                )}
              </div>

              {/* Direct Seller Contacts */}
              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                {garage.phone && (
                  <a
                    href={`tel:${garage.phone.replace(/\s+/g, '')}`}
                    data-testid="showroom-hero-call-btn"
                    style={{ backgroundColor: accentColor }}
                    className="h-11 px-5 rounded-xl text-sm font-bold text-white inline-flex items-center gap-2 hover:opacity-90 transition whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{garage.phone}</span>
                  </a>
                )}

                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="showroom-hero-whatsapp-btn"
                    className="h-11 px-4 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>WhatsApp</span>
                  </a>
                )}

                {garage.email && (
                  <a
                    href={`mailto:${garage.email}`}
                    data-testid="showroom-hero-email-btn"
                    className="h-11 px-4 rounded-xl text-sm font-semibold border border-stone-300 bg-white hover:bg-stone-50 text-slate-800 inline-flex items-center gap-2 transition whitespace-nowrap"
                  >
                    <Mail className="w-4 h-4 text-slate-500" />
                    <span>{L('E-mail', 'Написать', 'Էլ․ փոստ', 'ელფოსტა')}</span>
                  </a>
                )}
              </div>
            </div>
          </section>

          {/* Search & Filter Bar */}
          <section className="bg-white border border-stone-200 rounded-2xl p-4 shadow-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
              <div className="lg:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-testid="showroom-search-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={L(
                    'Rechercher marque, modèle...',
                    'Поиск марки, модели...',
                    'Փնտրել մակնիշ, մոդել...',
                    'ძებნა მარკით, მოდელით...'
                  )}
                  className="w-full h-11 pl-10 pr-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
                />
              </div>

              <select
                aria-label={L('Marque', 'Марка', 'Մակնիշ', 'მარკა')}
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

              <select
                aria-label={L('Carburant', 'Топливо', 'Վառելիք', 'საწვავი')}
                value={fuelFilter}
                onChange={(e) => setFuelFilter(e.target.value)}
                className="h-11 px-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-800 focus:outline-none focus:bg-white"
              >
                <option value="all">{L('Tous carburants', 'Любое топливо', 'Ցանկացած վառելիք', 'ნებისმიერი საწვავი')}</option>
                {fuels.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <select
                aria-label={L('Boîte de vitesse', 'Коробка передач', 'Փոխանցումատուփ', 'კოლოფი')}
                value={txFilter}
                onChange={(e) => setTxFilter(e.target.value)}
                className="h-11 px-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-800 focus:outline-none focus:bg-white"
              >
                <option value="all">{L('Toutes boîtes', 'Любая КПП', 'Ցանկացած տուփ', 'ნებისმიერი კოლოფი')}</option>
                {transmissions.map((tx) => (
                  <option key={tx} value={tx}>
                    {tx}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder={L('Prix max €', 'Цена до €', 'Առավելագույն գին €', 'მაქს. ფასი €')}
                  className="w-full h-11 px-3 rounded-xl border border-stone-200 bg-stone-50 text-sm text-slate-900 tabular-nums focus:outline-none focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-slate-500">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="font-semibold text-slate-700 tabular-nums">
                  {visibleListings.length}{' '}
                  {L('résultat(s)', 'найдено авто', 'արդյունք', 'ნაპოვნი ავტომობილი')}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="showroom-sort-select" className="text-xs text-slate-500">
                  {L('Trier :', 'Сортировка:', 'Տեսակավորում՝', 'დალაგება:')}
                </label>
                <select
                  id="showroom-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
                  className="h-9 px-2.5 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-slate-800"
                >
                  <option value="newest">{L('Plus récents', 'Сначала новые', 'Նորերը սկզբում', 'უახლესი')}</option>
                  <option value="price_asc">{L('Prix croissant', 'Цена по возрастанию', 'Գին՝ աճման կարգով', 'ფასი ზრდადობით')}</option>
                  <option value="price_desc">{L('Prix décroissant', 'Цена по убыванию', 'Գին՝ նվազման կարգով', 'ფასი კლებადობით')}</option>
                  <option value="mileage_asc">{L('Kilométrage croissant', 'Меньше пробег', 'Ամենաքիչ վազքը', 'ნაკლები გარბენი')}</option>
                  <option value="year_desc">{L('Année récente', 'Новее по году', 'Նոր տարեթիվ', 'უფრო ახალი წელი')}</option>
                </select>
              </div>
            </div>
          </section>

          {/* Uniform Vehicle Grid */}
          {visibleListings.length === 0 ? (
            <div className="bg-white border border-stone-200 rounded-2xl p-12 text-center space-y-2">
              <p className="text-base font-bold text-slate-900">
                {L(
                  'Aucun véhicule ne correspond à vos critères',
                  'Нет автомобилей по выбранным параметрам',
                  'Ընտրված չափանիշներով մեքենա չգտնվեց',
                  'არჩეული ფილტრებით ავტომობილი ვერ მოიძებნა'
                )}
              </p>
              <p className="text-sm text-slate-500">
                {L(
                  'Essayez d’élargir votre recherche ou contactez directement le garage.',
                  'Попробуйте сбросить фильтры или свяжитесь с гаражом напрямую.',
                  'Փորձեք փոխել ֆիլտրերը կամ կապվել ավտոսրահի հետ։',
                  'სცადეთ ფილტრების შეცვლა ან დაუკავშირდით გარაჟს.'
                )}
              </p>
            </div>
          ) : (
            <section
              data-testid="showroom-vehicles-grid"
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
                    data-testid={`showroom-vehicle-card-${item.vehicleId}`}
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

                      <div className="pt-3 border-t border-stone-100 flex items-center justify-between gap-2 text-xs font-bold">
                        <span style={{ color: accentColor }}>
                          {L('Voir la fiche', 'Подробнее', 'Մանրամասն', 'დეტალურად')} →
                        </span>
                        {item.powerHp && (
                          <span className="text-slate-400 font-medium tabular-nums">
                            {item.powerHp} ch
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
      )}

      <footer className="border-t border-stone-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            {garage?.title || slug}
            {garage?.city ? ` · ${garage.city}` : ''}
          </span>
          <button
            type="button"
            onClick={onNavigateMarketplace}
            className="font-semibold text-slate-700 hover:text-slate-950 transition cursor-pointer"
          >
            {L(
              'Découvrir tous les véhicules du catalogue →',
              'Смотреть общий каталог всех гаражей →',
              'Դիտել բոլոր ավտոսրահների կատալոգը →',
              'ყველა გარაჟის კატალოგის ნახვა →'
            )}
          </button>
        </div>
      </footer>

      <PublicVehicleModal
        listing={selectedListing}
        accentColor={accentColor}
        showGarageLink={false}
        onClose={() => setSelectedListing(null)}
      />
    </div>
  );
};
