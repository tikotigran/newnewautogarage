import React, { useEffect, useMemo, useState } from 'react';
import {
  CarFront,
  Globe,
  Loader2,
  MapPin,
  Phone,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { PublicGarageProfile, PublicVehicleListing } from '../../types/garage';
import {
  fetchPublicGarageBySlug,
  fetchPublicListingsForGarage,
} from '../../services/publicShowroomService';
import {
  filterPublicListings,
  getPublicListingId,
  PublicListingSortOrder,
  sortPublicListings,
} from '../../utils/publicShowroomUtils';

interface PublicGarageShowroomProps {
  slug: string;
  onSelectVehicle: (listing: PublicVehicleListing) => void;
  onNavigateMarketplace: () => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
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
    const parsedMaxPrice = maxPrice.trim() !== '' ? Number(maxPrice) : null;
    const filtered = filterPublicListings(listings, {
      search,
      brand: brandFilter,
      fuelType: fuelFilter,
      transmission: txFilter,
      maxPrice: parsedMaxPrice !== null && Number.isFinite(parsedMaxPrice) && parsedMaxPrice > 0 ? parsedMaxPrice : null,
    });
    return sortPublicListings(filtered, sortBy);
  }, [listings, search, brandFilter, fuelFilter, txFilter, maxPrice, sortBy]);

  const accentColor = garage?.accentColor || '#1E3A5F';

  return (
    <div
      data-testid="public-garage-showroom-page"
      className="public-storefront-root min-h-screen bg-stone-50 text-slate-900 flex flex-col"
    >
      {/* Clean Public Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {garage?.logoUrl ? (
              <img
                src={garage.logoUrl}
                alt={garage.title}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-lg object-contain border border-stone-200 bg-white shrink-0"
              />
            ) : (
              <div
                style={{ backgroundColor: accentColor }}
                className="w-8 h-8 rounded-lg text-white flex items-center justify-center shrink-0"
              >
                <CarFront className="w-4 h-4" />
              </div>
            )}
            <span className="font-bold text-sm sm:text-base tracking-tight text-slate-900 truncate whitespace-nowrap">
              {garage?.title || slug}
            </span>
          </div>

          <nav className="flex items-center gap-4 shrink-0">
            <button
              type="button"
              data-testid="showroom-to-catalogue-btn"
              onClick={onNavigateMarketplace}
              className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[36px]"
            >
              <Globe className="w-4 h-4 text-slate-500" />
              <span>Catalogue global</span>
            </button>
          </nav>
        </div>
      </header>

      {loading ? (
        <main className="flex-1 flex flex-col items-center justify-center py-20 px-4">
          <Loader2 className="w-7 h-7 animate-spin text-slate-600 mb-2.5" />
          <p className="text-sm text-slate-500">Chargement de la vitrine...</p>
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
              Vitrine indisponible ou introuvable
            </h1>
            <p className="text-sm text-slate-600">
              Ce garage n’a pas encore activé sa vitrine publique ou l’adresse est incorrecte.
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
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-6 space-y-5">
          {/* Editorial Garage Hero */}
          <section className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-xs">
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
                  <span>Vitrine officielle</span>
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
                    {listings.length} {listings.length > 1 ? 'véhicules en stock' : 'véhicule en stock'}
                  </span>
                </div>

                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                  {garage.title}
                </h1>

                {garage.description && (
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {garage.description}
                  </p>
                )}
              </div>

              {/* Direct Garage Phone Contact ONLY (WhatsApp and Write/Email are on individual vehicle pages) */}
              {garage.phone && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={`tel:${garage.phone.replace(/\s+/g, '')}`}
                    data-testid="showroom-hero-call-btn"
                    style={{ backgroundColor: accentColor }}
                    className="h-10 px-4 rounded-xl text-sm font-bold text-white inline-flex items-center gap-2 hover:opacity-90 transition whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4" />
                    <span>{garage.phone}</span>
                  </a>
                </div>
              )}
            </div>
          </section>

          {/* Search & Filter Bar */}
          <section className="bg-white border border-stone-200 rounded-2xl p-3.5 sm:p-4 shadow-xs space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <div className="lg:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  data-testid="showroom-search-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Rechercher marque, modèle..."
                  className="w-full h-9 pl-9 pr-3 rounded-xl border border-stone-200 bg-stone-50 text-xs sm:text-sm text-slate-900 focus:outline-none focus:bg-white focus:border-slate-400"
                />
              </div>

              <select
                aria-label="Marque"
                value={brandFilter}
                onChange={(e) => setBrandFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs sm:text-sm text-slate-800 focus:outline-none focus:bg-white"
              >
                <option value="all">Toutes marques</option>
                {brands.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>

              <select
                aria-label="Énergie"
                value={fuelFilter}
                onChange={(e) => setFuelFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs sm:text-sm text-slate-800 focus:outline-none focus:bg-white"
              >
                <option value="all">Toutes énergies</option>
                {fuels.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>

              <select
                aria-label="Boîte de vitesse"
                value={txFilter}
                onChange={(e) => setTxFilter(e.target.value)}
                className="h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs sm:text-sm text-slate-800 focus:outline-none focus:bg-white"
              >
                <option value="all">Toutes boîtes</option>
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
                  placeholder="Prix max €"
                  className="w-full h-9 px-3 rounded-xl border border-stone-200 bg-stone-50 text-xs sm:text-sm text-slate-900 tabular-nums focus:outline-none focus:bg-white"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-0.5 text-xs text-slate-500">
              <div className="flex items-center gap-1.5">
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span className="font-semibold text-slate-700 tabular-nums">
                  {visibleListings.length} {visibleListings.length > 1 ? 'résultats' : 'résultat'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="showroom-sort-select" className="text-xs text-slate-500">
                  Trier :
                </label>
                <select
                  id="showroom-sort-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as PublicListingSortOrder)}
                  className="h-8 px-2.5 rounded-lg border border-stone-200 bg-white text-xs font-semibold text-slate-800"
                >
                  <option value="newest">Plus récents</option>
                  <option value="price_asc">Prix croissant</option>
                  <option value="price_desc">Prix décroissant</option>
                  <option value="mileage_asc">Kilométrage croissant</option>
                  <option value="year_desc">Année récente</option>
                </select>
              </div>
            </div>
          </section>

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
            <section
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
                          <h2 className="text-base font-bold text-slate-900 leading-snug">
                            {item.brand} {item.model}
                          </h2>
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
            </section>
          )}
        </main>
      )}

      <footer className="border-t border-stone-200 bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
          <span>
            {garage?.title || slug}
            {garage?.city ? ` · ${garage.city}` : ''}
          </span>
          <button
            type="button"
            onClick={onNavigateMarketplace}
            className="font-semibold text-slate-700 hover:text-slate-950 transition cursor-pointer"
          >
            Découvrir tous les véhicules du catalogue →
          </button>
        </div>
      </footer>
    </div>
  );
};
