import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowRightLeft,
  CarFront,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { PublicGarageProfile, PublicVehicleListing } from '../../types/garage';
import {
  fetchPublicGarageBySlug,
  fetchPublicListingsForGarage,
} from '../../services/publicShowroomService';
import {
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsEmbedUrl,
  buildPublicReprisePath,
  buildPublicVehiclesPath,
  buildWazeNavigationUrl,
  formatGroupedScheduleLines,
  formatPublicGarageFullAddress,
  getPublicListingId,
  isGarageOpenAtTime,
  isGarageRepriseEnabled,
  normalizeWhatsappHref,
  sanitizeWeeklySchedule,
  sortPublicListings,
} from '../../utils/publicShowroomUtils';
import {
  PublicGarageFooter,
  PublicGarageHeader,
  PublicGarageVehicleCard,
} from './PublicGarageChrome';

interface PublicGarageShowroomProps {
  slug: string;
  onSelectVehicle: (listing: PublicVehicleListing) => void;
  onNavigateVehicles?: () => void;
  onNavigateReprise?: () => void;
  onNavigateMarketplace: () => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
}

const MAX_RECENT_HOME_VEHICLES = 6;

export const PublicGarageShowroom: React.FC<PublicGarageShowroomProps> = ({
  slug,
  onSelectVehicle,
  onNavigateVehicles,
  onNavigateReprise,
  onNavigateMarketplace,
}) => {
  const [loading, setLoading] = useState(true);
  const [garage, setGarage] = useState<PublicGarageProfile | null>(null);
  const [listings, setListings] = useState<PublicVehicleListing[]>([]);
  const [failedCards, setFailedCards] = useState<Record<string, boolean>>({});
  const [bannerLoadError, setBannerLoadError] = useState(false);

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
    setBannerLoadError(false);
    setFailedCards({});
  }, [slug]);

  useEffect(() => {
    if (!garage?.title) return;
    const previousTitle = document.title;
    document.title = garage.title;
    return () => {
      document.title = previousTitle;
    };
  }, [garage?.title]);

  // Honor #contact-acces hash after loading when arriving from /vehicules or /reprise
  useEffect(() => {
    if (loading || !garage?.enabled) return;
    const hashId = window.location.hash.replace(/^#/, '');
    if (!hashId) return;
    const timer = window.setTimeout(() => {
      const target = document.getElementById(hashId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [loading, garage?.enabled, slug]);

  const recentListings = useMemo(
    () => sortPublicListings(listings, 'newest').slice(0, MAX_RECENT_HOME_VEHICLES),
    [listings]
  );

  const effectiveSlug = garage?.slug || slug;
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

  const vehiclesPath = buildPublicVehiclesPath(effectiveSlug);
  const reprisePath = buildPublicReprisePath(effectiveSlug);

  const handleNavigateVehicles = (event?: React.MouseEvent) => {
    if (event) {
      event.preventDefault();
    }
    if (onNavigateVehicles) {
      onNavigateVehicles();
      return;
    }
    window.history.pushState({}, '', vehiclesPath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleNavigateReprise = (event?: React.MouseEvent) => {
    if (event) {
      event.preventDefault();
    }
    if (onNavigateReprise) {
      onNavigateReprise();
      return;
    }
    window.history.pushState({}, '', reprisePath);
    window.dispatchEvent(new PopStateEvent('popstate'));
  };

  const handleNavigateHome = () => {
    if (window.location.hash) {
      window.history.replaceState({}, '', `/v/${encodeURIComponent(effectiveSlug)}`);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const scrollToSection = (sectionId: string) => {
    const target = document.getElementById(sectionId);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div
      data-testid="public-garage-showroom-page"
      className="public-storefront-root min-h-screen bg-stone-50 text-slate-900 flex flex-col"
    >
      <PublicGarageHeader
        slug={slug}
        garage={garage}
        activePage="home"
        showNav={!loading && Boolean(garage?.enabled)}
        onNavigateHome={handleNavigateHome}
        onNavigateVehicles={() => handleNavigateVehicles()}
        onNavigateReprise={() => handleNavigateReprise()}
        onNavigateContact={() => scrollToSection('contact-acces')}
      />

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
              className="w-full h-10 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-bold transition cursor-pointer"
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
                    {listings.length}{' '}
                    {listings.length > 1 ? 'véhicules disponibles' : 'véhicule disponible'}
                  </span>
                </div>

                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white text-balance">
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
                  <a
                    href={vehiclesPath}
                    data-testid="showroom-hero-vehicles-btn"
                    onClick={handleNavigateVehicles}
                    className="h-10 px-5 rounded-xl bg-white text-slate-950 hover:bg-stone-100 text-sm font-bold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer shadow-sm"
                  >
                    <CarFront className="w-4 h-4" />
                    <span className="tabular-nums">
                      Voir nos véhicules ({listings.length})
                    </span>
                  </a>
                  {showRepriseSection && (
                    <a
                      href={reprisePath}
                      data-testid="showroom-hero-reprise-btn"
                      onClick={handleNavigateReprise}
                      className="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/20 border border-white/25 text-white text-sm font-semibold inline-flex items-center gap-2 transition whitespace-nowrap cursor-pointer"
                    >
                      <ArrowRightLeft className="w-4 h-4" />
                      <span>Estimer ma reprise</span>
                    </a>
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

          <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-12">
            {/* Section 1: Nos véhicules récents (preview of up to 6 newest) */}
            <section
              id="nos-vehicules"
              data-testid="showroom-recent-vehicles-section"
              className="scroll-mt-20 space-y-5"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                    Nos véhicules récents
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
                    Derniers arrivages disponibles immédiatement en concession
                  </p>
                </div>
                {listings.length > 0 && (
                  <a
                    href={vehiclesPath}
                    onClick={handleNavigateVehicles}
                    style={{ color: accentColor }}
                    className="text-sm font-bold hover:underline inline-flex items-center gap-1 whitespace-nowrap tabular-nums"
                  >
                    <span>Tout voir ({listings.length})</span>
                    <ArrowRight className="w-4 h-4 shrink-0" />
                  </a>
                )}
              </div>

              {recentListings.length === 0 ? (
                <div className="bg-white border border-stone-200 rounded-2xl p-10 text-center space-y-1.5">
                  <p className="text-sm font-bold text-slate-900">
                    Aucun véhicule disponible pour le moment
                  </p>
                  <p className="text-xs sm:text-sm text-slate-500">
                    Notre parc est régulièrement renouvelé. Contactez directement le garage pour plus d’informations.
                  </p>
                </div>
              ) : (
                <>
                  <div
                    data-testid="showroom-vehicles-grid"
                    className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5"
                  >
                    {recentListings.map((item) => {
                      const listingId = getPublicListingId(item);
                      return (
                        <PublicGarageVehicleCard
                          key={listingId}
                          listing={item}
                          accentColor={accentColor}
                          imageFailed={Boolean(failedCards[listingId])}
                          onImageError={(id) =>
                            setFailedCards((prev) => ({ ...prev, [id]: true }))
                          }
                          onSelect={onSelectVehicle}
                        />
                      );
                    })}
                  </div>

                  <div className="pt-2 flex justify-center">
                    <a
                      href={vehiclesPath}
                      data-testid="showroom-view-all-vehicles-btn"
                      onClick={handleNavigateVehicles}
                      style={{ backgroundColor: accentColor }}
                      className="h-11 px-6 rounded-xl text-white text-sm font-bold inline-flex items-center gap-2 hover:opacity-90 transition shadow-xs whitespace-nowrap tabular-nums"
                    >
                      <span>Voir tous nos véhicules ({listings.length})</span>
                      <span aria-hidden="true">→</span>
                    </a>
                  </div>
                </>
              )}
            </section>

            {/* Section 2: Compact Reprise CTA linking to dedicated /v/:slug/reprise page */}
            {showRepriseSection && (
              <section
                id="reprise"
                data-testid="showroom-reprise-section"
                className="scroll-mt-20 bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-xs"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
                  <div className="space-y-3 max-w-2xl">
                    <p
                      style={{ color: accentColor }}
                      className="text-xs font-bold inline-flex items-center gap-1.5"
                    >
                      <ArrowRightLeft className="w-3.5 h-3.5 shrink-0" />
                      <span>Service Reprise &amp; Rachat</span>
                    </p>
                    <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950">
                      Reprise de votre véhicule — Estimation gratuite
                    </h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                      Vous souhaitez vendre votre voiture actuelle ou l’utiliser comme apport ? Décrivez votre véhicule en quelques étapes et recevez une offre personnalisée de {garage.title}.
                    </p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-slate-500 pt-0.5">
                      <span>Réponse sous 24h ouvrées</span>
                      <span aria-hidden="true">·</span>
                      <span>Avec ou sans achat</span>
                      <span aria-hidden="true">·</span>
                      <span>Formalités prises en charge</span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    <a
                      href={reprisePath}
                      data-testid="showroom-reprise-cta-btn"
                      onClick={handleNavigateReprise}
                      className="h-12 px-6 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 shadow-xs transition whitespace-nowrap"
                    >
                      <span>Estimer ma reprise</span>
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    </a>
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
                  <div
                    className={`${
                      garageServices.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
                    } space-y-3.5`}
                  >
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
                          Implantation :{' '}
                          <strong className="text-slate-800">
                            {[garage.postalCode, garage.city].filter(Boolean).join(' ')}
                          </strong>
                        </span>
                      )}
                      {garage.siret && (
                        <span className="tabular-nums">
                          SIRET : <strong className="text-slate-800">{garage.siret}</strong>
                        </span>
                      )}
                      <span className="tabular-nums">
                        Stock actif :{' '}
                        <strong className="text-slate-800">
                          {listings.length} {listings.length > 1 ? 'véhicules' : 'véhicule'}
                        </strong>
                      </span>
                    </div>
                  </div>

                  {garageServices.length > 0 && (
                    <div className="lg:col-span-5 space-y-3">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Nos engagements &amp; services
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2.5">
                        {garageServices.map((serviceLabel) => {
                          const isRepriseService =
                            showRepriseSection && /reprise|rachat/i.test(serviceLabel);
                          if (isRepriseService) {
                            return (
                              <a
                                key={serviceLabel}
                                href={reprisePath}
                                data-testid="showroom-service-reprise-link"
                                onClick={handleNavigateReprise}
                                className="flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl bg-stone-50 hover:bg-stone-100 border border-stone-200/80 hover:border-slate-300 text-sm font-semibold text-slate-800 transition"
                              >
                                <span className="flex items-center gap-2.5 min-w-0">
                                  <CheckCircle2
                                    style={{ color: accentColor }}
                                    className="w-4 h-4 shrink-0"
                                  />
                                  <span className="truncate">{serviceLabel}</span>
                                </span>
                                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                              </a>
                            );
                          }
                          return (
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
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Section 4: Contact, horaires & accès */}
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
                          {(() => {
                            const explicitPhysicalAddress = (
                              garage.showroomAddress ||
                              garage.address ||
                              ''
                            ).trim();
                            const cityLine = [garage.postalCode, garage.city]
                              .map((part) => (part || '').trim())
                              .filter(Boolean)
                              .join(' ');
                            const hasStructured = Boolean((garage.streetAddress || '').trim() || cityLine);
                            return (
                              <p
                                data-testid="public-contact-address"
                                className="text-sm font-semibold text-slate-900 mt-0.5"
                              >
                                {explicitPhysicalAddress ? (
                                  <span>{explicitPhysicalAddress}</span>
                                ) : hasStructured ? (
                                  <>
                                    {garage.streetAddress && (
                                      <span className="block">{garage.streetAddress}</span>
                                    )}
                                    {cityLine && <span>{cityLine}</span>}
                                  </>
                                ) : (
                                  <span>{fullAddress}</span>
                                )}
                              </p>
                            );
                          })()}
                        </div>
                      </div>
                    )}

                    {(() => {
                      const weeklySchedule = sanitizeWeeklySchedule(garage.weeklySchedule);
                      const openStatus = weeklySchedule ? isGarageOpenAtTime(weeklySchedule) : null;
                      const scheduleLines = weeklySchedule
                        ? formatGroupedScheduleLines(weeklySchedule)
                        : (garage.openingHours || '')
                            .split(/\s*\|\s*|\r?\n/)
                            .map((line) => line.trim())
                            .filter(Boolean);
                      if (scheduleLines.length === 0) return null;
                      return (
                        <div className="flex items-start gap-3" data-testid="public-opening-hours-block">
                          <div className="w-9 h-9 rounded-xl bg-stone-100 text-slate-700 flex items-center justify-center shrink-0">
                            <Clock className="w-4 h-4" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                                HORAIRES D&apos;OUVERTURE
                              </p>
                              {openStatus && (
                                <span
                                  data-testid="public-open-status-badge"
                                  className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-bold border ${
                                    openStatus.isOpenNow
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : 'bg-stone-100 text-slate-600 border-stone-200'
                                  }`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                      openStatus.isOpenNow ? 'bg-emerald-500' : 'bg-slate-400'
                                    }`}
                                  />
                                  {openStatus.isOpenNow ? 'Ouvert' : 'Fermé'}
                                </span>
                              )}
                            </div>

                            <div
                              data-testid="public-weekly-schedule-table"
                              className="mt-2 rounded-xl border border-stone-200 bg-stone-50/70 divide-y divide-stone-200/70 overflow-hidden"
                            >
                              {scheduleLines.map((line, idx) => {
                                const sepIdx = line.indexOf(' : ');
                                if (sepIdx === -1) {
                                  return (
                                    <div
                                      key={`${idx}-${line}`}
                                      className="px-3 py-2 text-xs font-medium text-slate-800"
                                    >
                                      {line}
                                    </div>
                                  );
                                }
                                const dayRange = line.slice(0, sepIdx).trim();
                                const hoursText = line.slice(sepIdx + 3).trim();
                                const isClosed = hoursText.toLowerCase() === 'fermé';
                                return (
                                  <div
                                    key={`${dayRange}-${idx}`}
                                    data-testid={`public-schedule-group-${idx}`}
                                    className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
                                  >
                                    <span className="font-bold text-slate-900 shrink-0">
                                      {dayRange}
                                    </span>
                                    {isClosed ? (
                                      <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-stone-200/80 text-slate-600 text-[11px] font-semibold">
                                        Fermé
                                      </span>
                                    ) : (
                                      <span className="tabular-nums text-right font-semibold text-slate-700 whitespace-nowrap">
                                        {hoursText}
                                      </span>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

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

      <PublicGarageFooter
        slug={slug}
        garage={garage}
        onNavigateHome={handleNavigateHome}
        onNavigateVehicles={() => handleNavigateVehicles()}
        onNavigateReprise={() => handleNavigateReprise()}
        onNavigateContact={() => scrollToSection('contact-acces')}
        onNavigateMarketplace={onNavigateMarketplace}
      />
    </div>
  );
};
