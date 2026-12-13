import React from 'react';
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

interface PublicGarageVehicleCardProps {
  listing: PublicVehicleListing;
  accentColor: string;
  imageFailed: boolean;
  onImageError: (listingId: string) => void;
  onSelect: (listing: PublicVehicleListing) => void;
}

export const PublicGarageVehicleCard: React.FC<PublicGarageVehicleCardProps> = ({
  listing,
  accentColor,
  imageFailed,
  onImageError,
  onSelect,
}) => {
  const listingId = getPublicListingId(listing);
  const thumb = listing.photos?.[0];
  const isBroken = !thumb || imageFailed;
  const specsSummary = [
    listing.year,
    `${(listing.mileage ?? 0).toLocaleString('fr-FR')} km`,
    listing.fuelType,
    listing.transmission,
  ]
    .filter(Boolean)
    .join(' · ');

  const subtitle = resolvePublicCardSubtitle(
    listing.brand,
    listing.model,
    listing.commercialDesignation
  );

  return (
    <article
      data-testid={`showroom-vehicle-card-${listingId}`}
      onClick={() => onSelect(listing)}
      className="group bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md hover:border-stone-300 transition flex flex-col cursor-pointer"
    >
      <div className="relative aspect-[16/10] w-full bg-stone-100 overflow-hidden">
        {!isBroken ? (
          <img
            src={thumb}
            alt={`${listing.brand} ${listing.model}`}
            referrerPolicy="no-referrer"
            onError={() => onImageError(listingId)}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
            <CarFront className="w-9 h-9 stroke-[1.5]" />
            <span className="text-xs font-medium text-slate-500">
              {listing.brand} {listing.model}
            </span>
          </div>
        )}
      </div>

      <div className="px-3.5 py-3 flex-1 flex flex-col justify-between gap-2">
        <div className="space-y-0.5">
          <div className="flex items-start justify-between gap-2.5">
            <h3 className="text-[15px] font-bold text-slate-900 leading-tight">
              {listing.brand} {listing.model}
            </h3>
            <span className="text-[15px] font-extrabold text-slate-950 tabular-nums shrink-0 leading-tight">
              {(listing.sellingPrice ?? 0) > 0
                ? `${listing.sellingPrice.toLocaleString('fr-FR')} €`
                : '—'}
            </span>
          </div>

          {subtitle && (
            <p className="text-xs font-medium text-slate-600 truncate">
              {subtitle}
            </p>
          )}

          <p className="text-xs text-slate-500 tabular-nums truncate pt-0.5">
            {specsSummary}
          </p>
        </div>

        <div className="pt-2 border-t border-stone-100 flex items-center justify-between gap-2 text-xs font-bold">
          <span style={{ color: accentColor }}>
            Voir la fiche →
          </span>
          {Boolean(listing.powerHp && listing.powerHp > 0) && (
            <span className="text-slate-400 font-medium tabular-nums">
              {listing.powerHp} ch
            </span>
          )}
        </div>
      </div>
    </article>
  );
};

interface PublicGarageVehicleListCardProps {
  listing: PublicVehicleListing;
  accentColor: string;
  garageName?: string;
  garageCity?: string;
  imageFailed: boolean;
  onImageError: (listingId: string) => void;
  onSelect: (listing: PublicVehicleListing) => void;
}

export const PublicGarageVehicleListCard: React.FC<PublicGarageVehicleListCardProps> = ({
  listing,
  accentColor,
  garageName,
  garageCity,
  imageFailed,
  onImageError,
  onSelect,
}) => {
  const listingId = getPublicListingId(listing);
  const thumb = listing.photos?.[0];
  const isBroken = !thumb || imageFailed;
  const specColumns: Array<{ label: string; value: string }> = [
    { label: 'Année', value: listing.year ? String(listing.year) : '—' },
    {
      label: 'Kilométrage',
      value: `${(listing.mileage ?? 0).toLocaleString('fr-FR')} km`,
    },
    ...(listing.fuelType ? [{ label: 'Énergie', value: listing.fuelType }] : []),
    ...(listing.transmission
      ? [{ label: 'Boîte de vitesses', value: listing.transmission }]
      : []),
    ...(listing.powerHp && listing.powerHp > 0
      ? [{ label: 'Puissance', value: `${listing.powerHp} ch` }]
      : []),
  ];

  const garageDisplay = [garageName || listing.garageTitle, garageCity]
    .filter(Boolean)
    .join(' · ');
  const subtitle = resolvePublicCardSubtitle(
    listing.brand,
    listing.model,
    listing.commercialDesignation
  );

  return (
    <article
      data-testid={`showroom-vehicle-list-card-${listingId}`}
      onClick={() => onSelect(listing)}
      className="group bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs hover:shadow-md hover:border-stone-300 transition flex flex-col sm:flex-row cursor-pointer p-2.5 sm:p-3 gap-3 sm:gap-5"
    >
      <div className="relative w-full sm:w-64 md:w-72 shrink-0 aspect-[16/10] rounded-xl bg-stone-100 overflow-hidden">
        {!isBroken ? (
          <img
            src={thumb}
            alt={`${listing.brand} ${listing.model}`}
            referrerPolicy="no-referrer"
            onError={() => onImageError(listingId)}
            className="w-full h-full object-cover group-hover:scale-[1.02] transition duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2">
            <CarFront className="w-9 h-9 stroke-[1.5]" />
            <span className="text-xs font-medium text-slate-500">
              {listing.brand} {listing.model}
            </span>
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5 px-1 sm:px-0 gap-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-base sm:text-[17px] font-bold text-slate-900 leading-tight truncate">
              {listing.brand} {listing.model}
            </h3>
            {subtitle && (
              <p className="text-xs sm:text-[13px] font-medium text-slate-600 truncate mt-0.5">
                {subtitle}
              </p>
            )}
          </div>
          <span className="text-lg sm:text-xl font-extrabold text-slate-950 tabular-nums shrink-0 leading-tight">
            {(listing.sellingPrice ?? 0) > 0
              ? `${listing.sellingPrice.toLocaleString('fr-FR')} €`
              : '—'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-start gap-x-6 gap-y-2">
          {specColumns.map((col) => (
            <div key={col.label} className="min-w-0">
              <div className="text-[11px] font-medium text-slate-400 leading-none">
                {col.label}
              </div>
              <div className="text-xs sm:text-[13px] font-semibold text-slate-800 tabular-nums mt-1 truncate">
                {col.value}
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2.5 border-t border-stone-100 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 min-w-0 truncate">
            <Store className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            <span className="truncate">{garageDisplay || 'Concession partenaire'}</span>
          </span>
          <span
            style={{ color: accentColor }}
            className="text-xs sm:text-[13px] font-bold shrink-0 group-hover:underline"
          >
            Voir la fiche →
          </span>
        </div>
      </div>
    </article>
  );
};
