import React, { useEffect, useRef, useState } from 'react';
import { CarFront, MessageCircle, Phone, Store } from 'lucide-react';
import { PublicGarageProfile, PublicVehicleListing } from '../../types/garage';
import {
  buildPublicReprisePath,
  buildPublicVehiclesPath,
  formatGroupedScheduleLines,
  formatPublicGarageFullAddress,
  formatPublicGarageLegalAddress,
  getPublicListingId,
  isGarageRepriseEnabled,
  normalizeWhatsappHref,
  resolvePublicCardSubtitle,
  sanitizeWeeklySchedule,
} from '../../utils/publicShowroomUtils';

export type PublicGarageActivePage = 'home' | 'vehicles' | 'reprise';

interface PublicGarageHeaderProps {
  slug: string;
  garage: PublicGarageProfile | null;
  activePage: PublicGarageActivePage;
  showNav: boolean;
  onNavigateHome: () => void;
  onNavigateVehicles: () => void;
  onNavigateReprise: () => void;
  onNavigateContact: () => void;
}

export const PublicGarageHeader: React.FC<PublicGarageHeaderProps> = ({
  slug,
  garage,
  activePage,
  showNav,
  onNavigateHome,
  onNavigateVehicles,
  onNavigateReprise,
  onNavigateContact,
}) => {
  const effectiveSlug = garage?.slug || slug;
  const homePath = `/v/${encodeURIComponent(effectiveSlug)}`;
  const vehiclesPath = buildPublicVehiclesPath(effectiveSlug);
  const reprisePath = buildPublicReprisePath(effectiveSlug);
  const contactPath = `${homePath}#contact-acces`;
  const accentColor = garage?.accentColor || '#1E3A5F';
  const whatsappHref = normalizeWhatsappHref(garage?.whatsapp);
  const showReprise = isGarageRepriseEnabled(garage);

  const navItems: Array<{
    key: PublicGarageActivePage | 'contact';
    label: string;
    href: string;
    testId: string;
    mobileTestId?: string;
    onClick: () => void;
  }> = [
    {
      key: 'home',
      label: 'Accueil',
      href: homePath,
      testId: 'showroom-nav-home',
      onClick: onNavigateHome,
    },
    {
      key: 'vehicles',
      label: 'Nos véhicules',
      href: vehiclesPath,
      testId: 'showroom-nav-vehicles',
      onClick: onNavigateVehicles,
    },
    ...(showReprise
      ? [
          {
            key: 'reprise' as const,
            label: 'Reprise',
            href: reprisePath,
            testId: 'showroom-nav-reprise',
            mobileTestId: 'showroom-mobile-nav-reprise',
            onClick: onNavigateReprise,
          },
        ]
      : []),
    {
      key: 'contact',
      label: 'Contact',
      href: contactPath,
      testId: 'showroom-nav-contact',
      onClick: onNavigateContact,
    },
  ];

  return (
    <header
      data-testid="public-garage-header"
      className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-stone-200"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand Logo + Title */}
        <a
          href={homePath}
          data-testid="showroom-brand-link"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome();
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
          <span className="font-bold text-sm sm:text-base tracking-tight text-slate-950 truncate whitespace-nowrap">
            {garage?.title || slug}
          </span>
        </a>

        {/* Unified Center Desktop Navigation */}
        {showNav && (
          <nav
            aria-label="Navigation du site"
            className="hidden md:flex items-center gap-7 shrink-0 h-full"
          >
            {navItems.map((item) => {
              const isActive = item.key === activePage;
              return (
                <a
                  key={item.key}
                  href={item.href}
                  data-testid={item.testId}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={(e) => {
                    e.preventDefault();
                    item.onClick();
                  }}
                  style={isActive ? { borderBottomColor: accentColor, color: '#020617' } : undefined}
                  className={`h-full inline-flex items-center text-sm border-b-2 transition whitespace-nowrap ${
                    isActive
                      ? 'font-bold text-slate-950'
                      : 'border-transparent font-medium text-slate-600 hover:text-slate-950'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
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

      {/* Unified Compact Mobile Navigation Strip */}
      {showNav && (
        <nav
          aria-label="Navigation mobile du site"
          className="md:hidden border-t border-stone-100 px-4 h-10 flex items-center gap-5 overflow-x-auto text-xs"
        >
          {navItems.map((item) => {
            const isActive = item.key === activePage;
            return (
              <a
                key={item.key}
                href={item.href}
                data-testid={item.mobileTestId}
                aria-current={isActive ? 'page' : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  item.onClick();
                }}
                style={isActive ? { borderBottomColor: accentColor, color: '#020617' } : undefined}
                className={`h-full inline-flex items-center border-b-2 whitespace-nowrap transition ${
                  isActive
                    ? 'font-bold text-slate-950'
                    : 'border-transparent font-medium text-slate-600 hover:text-slate-950'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      )}
    </header>
  );
};

interface PublicGarageFooterProps {
  slug: string;
  garage: PublicGarageProfile | null;
  onNavigateHome: () => void;
  onNavigateVehicles: () => void;
  onNavigateReprise: () => void;
  onNavigateContact: () => void;
  onNavigateMarketplace: () => void;
}

export const PublicGarageFooter: React.FC<PublicGarageFooterProps> = ({
  slug,
  garage,
  onNavigateHome,
  onNavigateVehicles,
  onNavigateReprise,
  onNavigateContact,
  onNavigateMarketplace,
}) => {
  const effectiveSlug = garage?.slug || slug;
  const homePath = `/v/${encodeURIComponent(effectiveSlug)}`;
  const vehiclesPath = buildPublicVehiclesPath(effectiveSlug);
  const reprisePath = buildPublicReprisePath(effectiveSlug);
  const contactPath = `${homePath}#contact-acces`;
  const accentColor = garage?.accentColor || '#1E3A5F';
  const heroSubtitle = (garage?.tagline || garage?.description || '').trim();
  const fullAddress = formatPublicGarageFullAddress(garage);
  const legalAddress = formatPublicGarageLegalAddress(garage);
  const legalName = (garage?.legalName || '').trim();
  const showDistinctLegalName = Boolean(
    legalName && legalName.toLowerCase() !== (garage?.title || '').trim().toLowerCase()
  );
  const showReprise = isGarageRepriseEnabled(garage);

  return (
    <footer
      data-testid="showroom-footer"
      className="bg-slate-950 text-slate-300 border-t border-slate-900 mt-auto"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 sm:gap-8">
          <div className="space-y-2.5">
            <a
              href={homePath}
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="inline-flex items-center gap-2.5"
            >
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
            </a>
            {heroSubtitle && (
              <p className="text-xs text-slate-400 leading-relaxed max-w-sm">
                {heroSubtitle}
              </p>
            )}
            {(showDistinctLegalName || garage?.siret || legalAddress) && (
              <div className="space-y-0.5 text-xs text-slate-400">
                {showDistinctLegalName && (
                  <p data-testid="footer-legal-name" className="font-medium text-slate-300">
                    {legalName}
                  </p>
                )}
                {garage?.siret && (
                  <p data-testid="footer-siret" className="tabular-nums">
                    SIRET : {garage.siret}
                  </p>
                )}
                {legalAddress && (
                  <p data-testid="footer-legal-address" className="leading-relaxed max-w-sm">
                    Siège social : {legalAddress}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Navigation
            </h3>
            <ul className="space-y-1.5 text-sm">
              <li>
                <a
                  href={homePath}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateHome();
                  }}
                  className="text-slate-300 hover:text-white transition"
                >
                  Accueil
                </a>
              </li>
              <li>
                <a
                  href={vehiclesPath}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateVehicles();
                  }}
                  className="text-slate-300 hover:text-white transition"
                >
                  Nos véhicules
                </a>
              </li>
              {showReprise && (
                <li>
                  <a
                    href={reprisePath}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigateReprise();
                    }}
                    className="text-slate-300 hover:text-white transition"
                  >
                    Reprise
                  </a>
                </li>
              )}
              <li>
                <a
                  href={contactPath}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigateContact();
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
              {fullAddress && <p data-testid="footer-physical-address">{fullAddress}</p>}
              {(() => {
                const weeklySchedule = sanitizeWeeklySchedule(garage?.weeklySchedule);
                const scheduleLines = weeklySchedule
                  ? formatGroupedScheduleLines(weeklySchedule)
                  : (garage?.openingHours || '')
                      .split(/\s*\|\s*|\r?\n/)
                      .map((line) => line.trim())
                      .filter(Boolean);
                if (scheduleLines.length === 0) return null;
                return (
                  <div data-testid="footer-opening-hours" className="space-y-0.5 text-slate-400">
                    {scheduleLines.map((line, idx) => (
                      <p key={`${idx}-${line}`}>{line}</p>
                    ))}
                  </div>
                );
              })()}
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
  );
};

const VehicleCardNoPhotoPlaceholder: React.FC<{
  brand: string;
  model: string;
  framed?: boolean;
}> = ({ brand, model, framed = false }) => (
  <div
    className={`w-full h-full bg-gradient-to-br from-stone-50 via-stone-100/80 to-slate-100/85 flex flex-col items-center justify-center gap-2 px-4 text-center ${
      framed ? 'rounded-xl' : ''
    }`}
  >
    <div className="w-11 h-11 rounded-2xl bg-white/95 border border-stone-200/80 shadow-2xs flex items-center justify-center text-slate-400 transition-transform duration-300 group-hover:scale-105">
      <CarFront className="w-5 h-5 stroke-[1.65]" />
    </div>
    <span className="text-xs font-medium text-slate-500 truncate max-w-full">
      {brand} {model}
    </span>
  </div>
);

const ListingCardPhotoSlider: React.FC<{
  photos?: string[];
  brand: string;
  model: string;
  listingId: string;
  imageFailed: boolean;
  onImageError: (listingId: string) => void;
}> = ({ photos, brand, model, listingId, imageFailed, onImageError }) => {
  const validPhotos = (photos || []).filter(
    (p): p is string => typeof p === 'string' && p.trim().length > 0
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenIndices, setBrokenIndices] = useState<Record<number, boolean>>({});
  const trackRef = useRef<HTMLDivElement | null>(null);
  const gestureRef = useRef<{
    startX: number;
    startScrollLeft: number;
    didSwipe: boolean;
    lastSwipeTs: number;
  }>({
    startX: 0,
    startScrollLeft: 0,
    didSwipe: false,
    lastSwipeTs: 0,
  });

  useEffect(() => {
    setActiveIndex(0);
    setBrokenIndices({});
    if (trackRef.current) {
      trackRef.current.scrollLeft = 0;
    }
  }, [listingId, validPhotos.length]);

  const allBroken =
    validPhotos.length === 0 ||
    imageFailed ||
    validPhotos.every((_, idx) => Boolean(brokenIndices[idx]));

  if (allBroken) {
    return <VehicleCardNoPhotoPlaceholder brand={brand} model={model} framed />;
  }

  if (validPhotos.length === 1) {
    return (
      <img
        src={validPhotos[0]}
        alt={`${brand} ${model}`}
        referrerPolicy="no-referrer"
        onError={() => {
          setBrokenIndices((prev) => ({ ...prev, 0: true }));
          onImageError(listingId);
        }}
        className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
      />
    );
  }

  const goToSlide = (targetIndex: number) => {
    const safeIndex = (targetIndex + validPhotos.length) % validPhotos.length;
    setActiveIndex(safeIndex);
    const el = trackRef.current;
    if (el && el.clientWidth > 0) {
      el.scrollTo({
        left: safeIndex * el.clientWidth,
        behavior: 'smooth',
      });
    }
  };

  const handleScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientWidth <= 0) return;
    const nextIdx = Math.max(
      0,
      Math.min(validPhotos.length - 1, Math.round(el.scrollLeft / el.clientWidth))
    );
    if (Math.abs(el.scrollLeft - gestureRef.current.startScrollLeft) > 6) {
      gestureRef.current.didSwipe = true;
      gestureRef.current.lastSwipeTs = Date.now();
    }
    if (nextIdx !== activeIndex) {
      setActiveIndex(nextIdx);
    }
  };

  const maxDots = 6;
  let dotStart = 0;
  let dotEnd = validPhotos.length;
  if (validPhotos.length > maxDots) {
    dotStart = Math.max(0, Math.min(validPhotos.length - maxDots, activeIndex - 2));
    dotEnd = dotStart + maxDots;
  }
  const dotIndices = Array.from(
    { length: dotEnd - dotStart },
    (_, offset) => dotStart + offset
  );

  return (
    <div
      data-testid={`showroom-list-card-carousel-${listingId}`}
      className="group/media relative w-full h-full select-none"
      onClick={(e) => {
        if (
          gestureRef.current.didSwipe ||
          Date.now() - gestureRef.current.lastSwipeTs < 280
        ) {
          e.stopPropagation();
          e.preventDefault();
          gestureRef.current.didSwipe = false;
        }
      }}
    >
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          gestureRef.current.startX = touch.clientX;
          gestureRef.current.startScrollLeft = trackRef.current?.scrollLeft ?? 0;
          gestureRef.current.didSwipe = false;
        }}
        onTouchMove={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          if (Math.abs(touch.clientX - gestureRef.current.startX) > 8) {
            gestureRef.current.didSwipe = true;
            gestureRef.current.lastSwipeTs = Date.now();
          }
        }}
        className="w-full h-full flex overflow-x-auto snap-x snap-mandatory no-scrollbar touch-pan-x"
      >
        {validPhotos.map((src, idx) => (
          <div
            key={`${listingId}-slide-${idx}`}
            className="w-full h-full shrink-0 snap-center snap-always relative bg-stone-100"
          >
            {!brokenIndices[idx] ? (
              <img
                src={src}
                alt={`${brand} ${model} (${idx + 1}/${validPhotos.length})`}
                referrerPolicy="no-referrer"
                draggable={false}
                onError={() => setBrokenIndices((prev) => ({ ...prev, [idx]: true }))}
                className="w-full h-full object-cover"
              />
            ) : (
              <VehicleCardNoPhotoPlaceholder brand={brand} model={model} />
            )}
          </div>
        ))}
      </div>

      {/* Bottom dot indicators */}
      <div
        data-testid={`showroom-list-card-dots-${listingId}`}
        className="absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 px-2 py-1 rounded-full bg-slate-950/30 backdrop-blur-xs"
      >
        {dotIndices.map((dotIdx) => (
          <button
            key={dotIdx}
            type="button"
            data-testid={`showroom-list-card-dot-${listingId}-${dotIdx}`}
            aria-label={`Photo ${dotIdx + 1}`}
            onTouchStart={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              e.preventDefault();
              goToSlide(dotIdx);
            }}
            className={`rounded-full transition-all cursor-pointer ${
              dotIdx === activeIndex
                ? 'w-2 h-1.5 bg-white'
                : 'w-1.5 h-1.5 bg-white/60 hover:bg-white/90'
            }`}
          />
        ))}
      </div>
    </div>
  );
};

interface PublicGarageVehicleCardProps {
  listing: PublicVehicleListing;
  accentColor: string;
  garageName?: string;
  garageCity?: string;
  imageFailed: boolean;
  onImageError: (listingId: string) => void;
  onSelect: (listing: PublicVehicleListing) => void;
}

export const PublicGarageVehicleCard: React.FC<PublicGarageVehicleCardProps> = ({
  listing,
  imageFailed,
  onImageError,
  onSelect,
}) => {
  const listingId = getPublicListingId(listing);
  const thumb = listing.photos?.[0];
  const isBroken = !thumb || imageFailed;

  const subtitle = resolvePublicCardSubtitle(
    listing.brand,
    listing.model,
    listing.commercialDesignation
  );

  const secondaryLine = [
    subtitle,
    listing.powerHp &&
    listing.powerHp > 0 &&
    !subtitle?.toLowerCase().includes(`${listing.powerHp}`)
      ? `${listing.powerHp} ch`
      : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const formattedTransmission = listing.transmission
    ? listing.transmission.toLowerCase() === 'automatique'
      ? 'Auto.'
      : listing.transmission
    : null;

  const specsLine = [listing.year, listing.fuelType, formattedTransmission]
    .filter(Boolean)
    .join(' · ');

  return (
    <article
      data-testid={`showroom-vehicle-card-${listingId}`}
      onClick={() => onSelect(listing)}
      className="group bg-white border border-stone-200/90 rounded-2xl overflow-hidden hover:shadow-lg hover:shadow-stone-200/60 hover:border-stone-300 hover:-translate-y-0.5 transition-all duration-200 flex flex-col cursor-pointer"
    >
      <div className="relative aspect-[16/10] w-full bg-stone-50 overflow-hidden">
        {!isBroken ? (
          <img
            src={thumb}
            alt={`${listing.brand} ${listing.model}`}
            referrerPolicy="no-referrer"
            onError={() => onImageError(listingId)}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
          />
        ) : (
          <VehicleCardNoPhotoPlaceholder brand={listing.brand} model={listing.model} />
        )}
      </div>

      <div className="p-4 flex-1 flex flex-col gap-1.5">
        <div className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-slate-950 tabular-nums leading-tight">
          {(listing.sellingPrice ?? 0) > 0
            ? `${listing.sellingPrice.toLocaleString('fr-FR')} €`
            : '—'}
        </div>

        <h3 className="text-[15px] font-bold text-slate-900 leading-snug truncate">
          {listing.brand} {listing.model}
          <span className="font-medium text-slate-500 tabular-nums">
            {' '}
            · {(listing.mileage ?? 0).toLocaleString('fr-FR')} km
          </span>
        </h3>

        <div className="space-y-0.5 text-[13px] text-slate-500 leading-snug">
          {secondaryLine && <p className="truncate">{secondaryLine}</p>}
          {specsLine && <p className="truncate tabular-nums">{specsLine}</p>}
        </div>
      </div>
    </article>
  );
};

interface PublicGarageVehicleListCardProps {
  listing: PublicVehicleListing;
  accentColor: string;
  garageName?: string;
  garageLogoUrl?: string;
  garageCity?: string;
  garagePostalCode?: string;
  imageFailed: boolean;
  onImageError: (listingId: string) => void;
  onSelect: (listing: PublicVehicleListing) => void;
}

export const PublicGarageVehicleListCard: React.FC<PublicGarageVehicleListCardProps> = ({
  listing,
  garageName,
  garageLogoUrl,
  garageCity,
  garagePostalCode,
  imageFailed,
  onImageError,
  onSelect,
}) => {
  const listingId = getPublicListingId(listing);
  const specColumns: Array<{ label: string; value: string }> = [
    { label: 'Année', value: listing.year ? String(listing.year) : '—' },
    {
      label: 'Kilométrage',
      value: `${(listing.mileage ?? 0).toLocaleString('fr-FR')} km`,
    },
    { label: 'Énergie', value: listing.fuelType || '—' },
    { label: 'Boîte de vitesse', value: listing.transmission || '—' },
  ];

  const resolvedGarageName = garageName || listing.garageTitle || '';
  const resolvedCity = garageCity || listing.garageCity || '';
  const resolvedPostal = garagePostalCode || listing.garagePostalCode || '';
  const locationParts = [resolvedCity, resolvedPostal].filter(Boolean).join(' ');
  const garageDisplay = [resolvedGarageName, locationParts].filter(Boolean).join(' · ');

  const subtitle = resolvePublicCardSubtitle(
    listing.brand,
    listing.model,
    listing.commercialDesignation
  );

  return (
    <article
      data-testid={`showroom-vehicle-list-card-${listingId}`}
      onClick={() => onSelect(listing)}
      className="group bg-white border border-stone-200/90 rounded-2xl overflow-hidden hover:shadow-lg hover:shadow-stone-200/60 hover:border-stone-300 hover:-translate-y-0.5 transition-all duration-200 flex flex-col sm:flex-row cursor-pointer p-3 sm:p-3.5 gap-3.5 sm:gap-5"
    >
      <div className="relative w-full sm:w-64 md:w-72 shrink-0 aspect-[16/10] rounded-xl bg-stone-50 overflow-hidden">
        <ListingCardPhotoSlider
          photos={listing.photos}
          brand={listing.brand}
          model={listing.model}
          listingId={listingId}
          imageFailed={imageFailed}
          onImageError={onImageError}
        />
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-between py-0 px-0 gap-2.5">
        <div className="space-y-1">
          <h3 className="text-base sm:text-[18px] font-bold text-slate-950 leading-snug line-clamp-2 sm:truncate">
            {listing.brand} {listing.model}
            {subtitle ? (
              <span className="font-normal text-slate-600"> {subtitle}</span>
            ) : null}
          </h3>

          <div className="text-xl sm:text-[22px] font-extrabold tracking-tight text-slate-950 tabular-nums leading-tight">
            {(listing.sellingPrice ?? 0) > 0
              ? `${listing.sellingPrice.toLocaleString('fr-FR')} €`
              : '—'}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-start gap-x-6 sm:gap-x-7 gap-y-2 w-fit max-w-full">
          {specColumns.map((col) => (
            <div key={col.label} className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400 leading-tight whitespace-nowrap">
                {col.label}
              </div>
              <div className="text-[13px] sm:text-sm font-semibold text-slate-800 tabular-nums mt-0.5 whitespace-nowrap">
                {col.value}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-0.5 flex items-center gap-2 text-xs font-medium text-slate-500 min-w-0">
          {garageLogoUrl ? (
            <img
              src={garageLogoUrl}
              alt={resolvedGarageName || 'Garage'}
              referrerPolicy="no-referrer"
              className="w-5 h-5 rounded-md object-contain bg-white border border-stone-200/80 shrink-0"
            />
          ) : (
            <Store className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          )}
          <span className="truncate">{garageDisplay || 'Concession partenaire'}</span>
        </div>
      </div>
    </article>
  );
};
