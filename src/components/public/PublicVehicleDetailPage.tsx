import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CarFront,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cog,
  ExternalLink,
  Fuel,
  Gauge,
  Globe,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShieldCheck,
  Store,
  Wrench,
  Zap,
} from 'lucide-react';
import { PublicGarageProfile, PublicVehicleListing } from '../../types/garage';
import {
  fetchPublicGarageBySlug,
  fetchPublicListingById,
  submitPublicInquiry,
} from '../../services/publicShowroomService';
import {
  buildPublicCarPath,
  buildPublicVehicleTechnicalRows,
  formatFirstRegistrationDate,
  getPublicListingId,
  normalizeCritAir,
  normalizeWhatsappHref,
  PublicInquiryValidationErrors,
  validatePublicInquiryInput,
} from '../../utils/publicShowroomUtils';
import {
  groupEquipmentsByCategory,
  sanitizeStringList,
} from '../../utils/vehicleEquipmentCatalog';

interface PublicVehicleDetailPageProps {
  listingId: string;
  origin: 'showroom' | 'marketplace';
  slug?: string;
  onBackToCatalogue: () => void;
  onOpenGarageShowroom: (slug: string) => void;
  onNavigateMarketplace: () => void;
  onNavigateWorkspace?: () => void;
  canReturnToWorkspace?: boolean;
}

const CRIT_AIR_BADGE_STYLES: Record<string, string> = {
  '0': 'bg-emerald-600 text-white border-emerald-700',
  '1': 'bg-purple-700 text-white border-purple-800',
  '2': 'bg-amber-400 text-slate-950 border-amber-500',
  '3': 'bg-orange-500 text-white border-orange-600',
  '4': 'bg-rose-900 text-white border-rose-950',
  '5': 'bg-zinc-700 text-white border-zinc-800',
};

export const PublicVehicleDetailPage: React.FC<PublicVehicleDetailPageProps> = ({
  listingId,
  origin,
  slug,
  onBackToCatalogue,
  onOpenGarageShowroom,
  onNavigateMarketplace,
}) => {

  const [loading, setLoading] = useState(true);
  const [listing, setListing] = useState<PublicVehicleListing | null>(null);
  const [garage, setGarage] = useState<PublicGarageProfile | null>(null);
  const [photoIdx, setPhotoIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  // Inline Inquiry Form state
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [formErrors, setFormErrors] = useState<PublicInquiryValidationErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submittedSuccess, setSubmittedSuccess] = useState(false);

  const inquirySectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setPhotoIdx(0);
      setFailedImages({});
      const found = await fetchPublicListingById(listingId);
      if (cancelled) return;
      setListing(found);
      if (found) {
        const targetSlug = slug || found.garageSlug;
        const g = await fetchPublicGarageBySlug(targetSlug);
        if (!cancelled) setGarage(g);
      } else if (slug) {
        const g = await fetchPublicGarageBySlug(slug);
        if (!cancelled) setGarage(g);
      }
      setLoading(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [listingId, slug]);

  const handleOpenInquiryForm = () => {
    setInquiryOpen(true);
    setSubmittedSuccess(false);
    setSubmitError(null);
    window.setTimeout(() => {
      inquirySectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  };

  const handleSubmitInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!listing || submitting) return;

    const nextInput = { firstName, lastName, phone, email, message };
    const errs = validatePublicInquiryInput(nextInput);
    setFormErrors(errs);
    setSubmitError(null);
    if (Object.keys(errs).length > 0) {
      return;
    }

    setSubmitting(true);
    try {
      const resolvedId = getPublicListingId(listing) || listingId;
      const vehicleUrl = buildPublicCarPath(origin, slug || listing.garageSlug, resolvedId);
      await submitPublicInquiry({
        listing,
        garage,
        input: nextInput,
        vehicleUrl,
      });
      setSubmittedSuccess(true);
      setFirstName('');
      setLastName('');
      setPhone('');
      setEmail('');
      setMessage('');
      setFormErrors({});
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Impossible d’envoyer la demande pour le moment.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const accentColor = garage?.accentColor || '#1E3A5F';
  const contactPhone = (garage?.phone || listing?.garagePhone || '').trim();
  const whatsappHref = normalizeWhatsappHref(
    garage?.whatsapp || listing?.garageWhatsapp || contactPhone
  );
  const photos = listing?.photos || [];
  const hasPhoto = photos.length > 0 && !failedImages[photoIdx];
  const resolvedTitle = listing
    ? `${listing.brand} ${listing.model}`.trim()
    : 'Véhicule';
  const formattedPrice =
    listing && listing.sellingPrice > 0
      ? `${listing.sellingPrice.toLocaleString('fr-FR')} €`
      : 'Prix sur demande';

  const versionText = (
    listing?.versionConstructeur ||
    listing?.commercialDesignation ||
    ''
  ).trim();
  const rawFinitionText = (listing?.finitionConstructeur || '').trim();
  const finitionText =
    rawFinitionText && !versionText.toLowerCase().includes(rawFinitionText.toLowerCase())
      ? rawFinitionText
      : '';
  const formattedFirstReg = formatFirstRegistrationDate(listing?.firstRegistrationDate);
  const normalizedCritAir = normalizeCritAir(listing?.critAir);
  const powerDinValue =
    listing?.powerHp && listing.powerHp > 0 ? `${listing.powerHp} Ch` : '';
  const powerFiscalValue =
    listing?.fiscalPowerCv && listing.fiscalPowerCv > 0 ? `${listing.fiscalPowerCv} Cv` : '';
  const combinedPowerValue = [powerDinValue, powerFiscalValue].filter(Boolean).join(' · ');

  const renderCritAirBadge = (level: string) => (
    <span
      data-testid="public-detail-critair-badge"
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold border tabular-nums ${
        CRIT_AIR_BADGE_STYLES[level] || 'bg-slate-700 text-white border-slate-800'
      }`}
    >
      <span className="w-1.5 h-1.5 rounded-full bg-current opacity-85" />
      <span>Crit&apos;Air {level}</span>
    </span>
  );

  // Right-side summary card keeps the 6 essential specs (Couleur stays exclusively in Caractéristiques on the left)
  const specs: {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    value: React.ReactNode;
  }[] = listing
    ? [
        {
          icon: Calendar,
          label: formattedFirstReg ? '1ère MEC' : 'Année',
          value: formattedFirstReg || String(listing.year),
        },
        {
          icon: Gauge,
          label: 'Kilométrage',
          value: `${listing.mileage.toLocaleString('fr-FR')} km`,
        },
        ...(listing.fuelType?.trim()
          ? [
              {
                icon: Fuel,
                label: 'Énergie',
                value: listing.fuelType.trim(),
              },
            ]
          : []),
        ...(listing.transmission?.trim()
          ? [
              {
                icon: Cog,
                label: 'Boîte',
                value: listing.transmission.trim(),
              },
            ]
          : []),
        ...(combinedPowerValue
          ? [
              {
                icon: Zap,
                label: 'Puissance',
                value: combinedPowerValue,
              },
            ]
          : []),
        ...(normalizedCritAir !== undefined
          ? [
              {
                icon: ShieldCheck,
                label: "Crit'Air",
                value: renderCritAirBadge(normalizedCritAir),
              },
            ]
          : []),
      ]
    : [];

  // Left-side Caractéristiques block: unique non-empty fields only (zero duplication with right summary card)
  const technicalSpecRows = buildPublicVehicleTechnicalRows(listing);
  const completedRepairs = listing ? sanitizeStringList(listing.completedRepairs, 30, 60) : [];
  const equipmentGroups = listing ? groupEquipmentsByCategory(listing.equipments) : [];
  const totalEquipmentsCount = equipmentGroups.reduce((acc, g) => acc + g.items.length, 0);

  return (
    <div
      data-testid="public-vehicle-detail-page"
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
              {garage?.title || listing?.garageTitle || 'Catalogue Auto Pro'}
            </span>
          </div>

          <nav className="flex items-center gap-4 shrink-0">
            <button
              type="button"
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
          <p className="text-sm text-slate-500">Chargement de la fiche...</p>
        </main>
      ) : !listing ? (
        <main
          data-testid="public-vehicle-not-found"
          className="flex-1 flex items-center justify-center px-4 py-16"
        >
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-6 sm:p-7 text-center shadow-xs space-y-3.5">
            <div className="w-11 h-11 rounded-xl bg-stone-100 text-slate-500 flex items-center justify-center mx-auto">
              <CarFront className="w-5 h-5" />
            </div>
            <h1 className="text-lg font-bold text-slate-900">
              Annonce introuvable ou retirée
            </h1>
            <p className="text-sm text-slate-600">
              Ce véhicule a peut-être été vendu ou retiré par le vendeur.
            </p>
            <button
              type="button"
              data-testid="public-detail-back-btn"
              onClick={onBackToCatalogue}
              className="w-full h-10 px-4 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-sm font-bold transition cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour au catalogue</span>
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 sm:py-6 space-y-5">
          {/* Top Breadcrumb / Back Action */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              data-testid="public-detail-back-btn"
              onClick={onBackToCatalogue}
              className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl bg-white border border-stone-200 hover:border-stone-300 hover:bg-stone-50 text-xs sm:text-sm font-bold text-slate-800 transition cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Retour au catalogue</span>
            </button>

            <button
              type="button"
              data-testid="public-detail-garage-badge-btn"
              onClick={() => onOpenGarageShowroom(listing.garageSlug)}
              className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-950 transition cursor-pointer"
            >
              <Store className="w-4 h-4 text-slate-400" />
              <span>{listing.garageTitle}</span>
              {(listing.garageCity || listing.garagePostalCode) && (
                <span className="text-slate-400">
                  · {[listing.garagePostalCode, listing.garageCity].filter(Boolean).join(' ')}
                </span>
              )}
            </button>
          </div>

          {/* Main Product Detail Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
            {/* Gallery (Top-left on desktop, 1st on mobile) */}
            <div className="lg:col-span-7 lg:col-start-1">
              <div className="bg-white border border-stone-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="relative aspect-[4/3] w-full bg-stone-100 overflow-hidden">
                  {hasPhoto ? (
                    <img
                      src={photos[photoIdx]}
                      alt={`${listing.brand} ${listing.model}`}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((prev) => ({ ...prev, [photoIdx]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2.5 bg-stone-100">
                      <CarFront className="w-14 h-14 stroke-[1.4]" />
                      <span className="text-sm font-medium text-slate-500">
                        {listing.brand} {listing.model}
                      </span>
                    </div>
                  )}

                  {photos.length > 1 && (
                    <>
                      <button
                        type="button"
                        aria-label="Photo précédente"
                        onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-900 shadow flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Photo suivante"
                        onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/95 hover:bg-white text-slate-900 shadow flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                      <div className="absolute bottom-3 right-3 px-2.5 py-0.5 rounded-md bg-slate-950/75 text-white text-xs font-semibold tabular-nums">
                        {photoIdx + 1} / {photos.length}
                      </div>
                    </>
                  )}
                </div>

                {photos.length > 1 && (
                  <div className="p-2.5 bg-white border-t border-stone-200 flex items-center gap-2 overflow-x-auto">
                    {photos.map((url, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setPhotoIdx(idx)}
                        aria-label={`${listing.brand} ${listing.model} ${idx + 1}`}
                        className={`relative w-18 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition cursor-pointer ${
                          idx === photoIdx
                            ? 'border-slate-900 opacity-100'
                            : 'border-transparent opacity-65 hover:opacity-100'
                        }`}
                      >
                        {!failedImages[idx] ? (
                          <img
                            src={url}
                            alt=""
                            referrerPolicy="no-referrer"
                            onError={() => setFailedImages((prev) => ({ ...prev, [idx]: true }))}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full bg-stone-200 flex items-center justify-center text-slate-400">
                            <CarFront className="w-4 h-4" />
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Right: Contiguous Purchase/Specs & Seller Contact Module (2nd on mobile, sticky right on desktop) */}
            <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-6 lg:sticky lg:top-20 space-y-4">
              <section className="bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-4">
                <div className="space-y-1">
                  <h1
                    data-testid="public-detail-title"
                    className="text-xl sm:text-2xl font-extrabold tracking-tight text-slate-950 leading-tight"
                  >
                    {resolvedTitle}
                  </h1>
                  {(versionText || finitionText) && (
                    <p
                      data-testid="public-detail-subtitle"
                      className="text-xs sm:text-sm font-medium text-slate-600"
                    >
                      {[versionText, finitionText].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>

                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Prix TTC
                  </p>
                  <p
                    data-testid="public-detail-price"
                    className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 tabular-nums mt-0.5"
                  >
                    {formattedPrice}
                  </p>
                </div>

                {/* Specs Grid (6 Key Summary Specs) */}
                <dl
                  data-testid="public-detail-specs"
                  className="grid grid-cols-2 gap-x-4 gap-y-3 py-3.5 border-y border-stone-200"
                >
                  {specs.map((spec) => {
                    const Icon = spec.icon;
                    return (
                      <div key={spec.label} className="space-y-0.5">
                        <dt className="text-[11px] text-slate-500 flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{spec.label}</span>
                        </dt>
                        <dd className="text-xs sm:text-sm font-semibold text-slate-900 tabular-nums">
                          {spec.value}
                        </dd>
                      </div>
                    );
                  })}
                </dl>

                {/* Seller Garage Block */}
                <div className="p-3.5 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        Vendeur professionnel
                      </p>
                      <p className="text-sm font-bold text-slate-900 truncate mt-0.5">
                        {listing.garageTitle}
                      </p>
                      {(listing.garageCity || listing.garagePostalCode) && (
                        <p className="text-xs text-slate-600 inline-flex items-center gap-1 mt-0.5">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          <span>
                            {[listing.garagePostalCode, listing.garageCity].filter(Boolean).join(' ')}
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="public-detail-all-garage-cars-btn"
                    onClick={() => onOpenGarageShowroom(listing.garageSlug)}
                    className="w-full h-8 px-3 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <span>Voir tout le stock de {listing.garageTitle}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Direct Contact CTAs */}
                <div className="space-y-2 pt-0.5">
                  <div className="flex flex-wrap gap-2">
                    {contactPhone && (
                      <a
                        href={`tel:${contactPhone.replace(/\s+/g, '')}`}
                        data-testid="public-detail-call-btn"
                        style={{ backgroundColor: accentColor }}
                        className="flex-1 min-w-[130px] h-10 px-4 rounded-xl text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-2 hover:opacity-90 transition"
                      >
                        <Phone className="w-4 h-4 shrink-0" />
                        <span>Appeler</span>
                      </a>
                    )}

                    {whatsappHref && (
                      <a
                        href={whatsappHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="public-detail-whatsapp-btn"
                        className="flex-1 min-w-[130px] h-10 px-4 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-2 transition"
                      >
                        <MessageCircle className="w-4 h-4 shrink-0" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                  </div>

                  <button
                    type="button"
                    data-testid="public-detail-write-btn"
                    onClick={handleOpenInquiryForm}
                    className="w-full h-10 px-4 rounded-xl text-xs sm:text-sm font-bold bg-[#0f172a] hover:bg-[#1e293b] text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Mail className="w-4 h-4 shrink-0" />
                    <span>Écrire au vendeur</span>
                  </button>
                </div>
              </section>
            </div>

            {/* Unique Complementary Specifications Card (Zero Duplication with Right Card) */}
            {technicalSpecRows.length > 0 && (
              <section
                data-testid="public-detail-technical-specs"
                className="lg:col-span-7 lg:col-start-1 bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-3"
              >
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Caractéristiques
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                  {technicalSpecRows.map((row) => (
                    <div
                      key={row.key}
                      data-testid={`public-detail-tech-row-${row.key}`}
                      className="flex items-center justify-between gap-4 py-2 border-b border-stone-100"
                    >
                      <dt className="text-xs text-slate-500 shrink-0">{row.label}</dt>
                      <dd className="text-xs sm:text-sm font-semibold text-slate-900 text-right tabular-nums">
                        {row.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}

            {/* Description Card */}
            {listing.description && (
              <section className="lg:col-span-7 lg:col-start-1 bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Description du véhicule
                </h2>
                <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                  {listing.description}
                </p>
              </section>
            )}

            {/* Réparations effectuées */}
            {completedRepairs.length > 0 && (
              <section
                data-testid="public-detail-completed-repairs"
                className="lg:col-span-7 lg:col-start-1 bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 inline-flex items-center gap-1.5">
                    <Wrench className="w-3.5 h-3.5 text-slate-400" />
                    <span>Réparations effectuées</span>
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-stone-100 text-slate-700 text-[11px] font-bold tabular-nums">
                    {completedRepairs.length}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {completedRepairs.map((item) => (
                    <span
                      key={item}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-semibold text-slate-800"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>{item}</span>
                    </span>
                  ))}
                </div>
              </section>
            )}

            {/* Équipements et options (grouped by category) */}
            {equipmentGroups.length > 0 && (
              <section
                data-testid="public-detail-equipments"
                className="lg:col-span-7 lg:col-start-1 bg-white border border-stone-200 rounded-2xl p-5 shadow-xs space-y-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Équipements et options
                  </h2>
                  <span className="px-2 py-0.5 rounded-md bg-stone-100 text-slate-700 text-[11px] font-bold tabular-nums">
                    {totalEquipmentsCount}
                  </span>
                </div>

                <div className="space-y-4">
                  {equipmentGroups.map((group) => (
                    <div
                      key={group.category}
                      data-testid={`public-detail-equipment-group-${group.category}`}
                      className="space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-stone-100">
                        <h3 className="text-xs font-bold text-slate-900">{group.category}</h3>
                        <span className="text-[11px] font-semibold text-slate-400 tabular-nums">
                          {group.items.length}
                        </span>
                      </div>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1.5">
                        {group.items.map((option) => (
                          <li
                            key={option}
                            className="flex items-start gap-2 text-xs sm:text-sm text-slate-700"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span>{option}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>

          {/* Inline Vehicle Inquiry Form */}
          {inquiryOpen && (
            <section
              ref={inquirySectionRef}
              data-testid="public-inquiry-section"
              className="bg-white border border-stone-200 rounded-2xl p-5 sm:p-6 shadow-sm max-w-3xl mx-auto space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base sm:text-lg font-bold text-slate-950">
                    Contacter le vendeur pour ce véhicule
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Les informations du véhicule sont automatiquement jointes à votre demande.
                  </p>
                </div>
              </div>

              {/* Auto-attached Compact Vehicle Banner */}
              <div
                data-testid="public-inquiry-vehicle-banner"
                className="flex items-center gap-3 p-2.5 rounded-xl bg-stone-50 border border-stone-200"
              >
                <div className="w-18 h-12 rounded-lg overflow-hidden bg-stone-200 shrink-0">
                  {photos[0] && !failedImages[0] ? (
                    <img
                      src={photos[0]}
                      alt={resolvedTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <CarFront className="w-5 h-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {resolvedTitle}
                    {versionText ? ` · ${versionText}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {listing.year} · {listing.mileage.toLocaleString('fr-FR')} km
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-extrabold text-slate-950 tabular-nums">
                    {formattedPrice}
                  </p>
                </div>
              </div>

              {submittedSuccess ? (
                <div
                  data-testid="public-inquiry-success"
                  className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-2.5"
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>Votre message a bien été envoyé au garage !</span>
                  </div>
                  <p className="text-xs text-emerald-800">
                    {listing.garageTitle} a reçu votre demande concernant {resolvedTitle} et vous recontactera rapidement.
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmittedSuccess(false)}
                    className="h-8 px-3.5 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-emerald-900 hover:bg-emerald-100 transition cursor-pointer"
                  >
                    Envoyer un autre message
                  </button>
                </div>
              ) : (
                <form
                  data-testid="public-inquiry-form"
                  onSubmit={(e) => void handleSubmitInquiry(e)}
                  noValidate
                  className="space-y-3.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="inquiry-firstName" className="block text-xs font-bold text-slate-700 mb-1">
                        Prénom *
                      </label>
                      <input
                        id="inquiry-firstName"
                        data-testid="inquiry-firstName-input"
                        type="text"
                        required
                        value={firstName}
                        onChange={(e) => {
                          setFirstName(e.target.value);
                          setFormErrors((prev) => ({ ...prev, firstName: false }));
                        }}
                        placeholder="Jean"
                        className={`w-full h-10 px-3 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                          formErrors.firstName ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                        }`}
                      />
                      {formErrors.firstName && (
                        <p className="text-[11px] text-red-600 mt-1">Prénom requis</p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="inquiry-lastName" className="block text-xs font-bold text-slate-700 mb-1">
                        Nom *
                      </label>
                      <input
                        id="inquiry-lastName"
                        data-testid="inquiry-lastName-input"
                        type="text"
                        required
                        value={lastName}
                        onChange={(e) => {
                          setLastName(e.target.value);
                          setFormErrors((prev) => ({ ...prev, lastName: false }));
                        }}
                        placeholder="Dupont"
                        className={`w-full h-10 px-3 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                          formErrors.lastName ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                        }`}
                      />
                      {formErrors.lastName && (
                        <p className="text-[11px] text-red-600 mt-1">Nom requis</p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label htmlFor="inquiry-phone" className="block text-xs font-bold text-slate-700 mb-1">
                        Téléphone *
                      </label>
                      <input
                        id="inquiry-phone"
                        data-testid="inquiry-phone-input"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          setFormErrors((prev) => ({ ...prev, phone: false }));
                        }}
                        placeholder="+33 6 12 34 56 78"
                        className={`w-full h-10 px-3 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                          formErrors.phone ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                        }`}
                      />
                      {formErrors.phone && (
                        <p className="text-[11px] text-red-600 mt-1">
                          Numéro de téléphone valide requis
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="inquiry-email" className="block text-xs font-bold text-slate-700 mb-1">
                        E-mail (optionnel)
                      </label>
                      <input
                        id="inquiry-email"
                        data-testid="inquiry-email-input"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          setFormErrors((prev) => ({ ...prev, email: false }));
                        }}
                        placeholder="client@example.fr"
                        className={`w-full h-10 px-3 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                          formErrors.email ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                        }`}
                      />
                      {formErrors.email && (
                        <p className="text-[11px] text-red-600 mt-1">Adresse e-mail invalide</p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="inquiry-message" className="block text-xs font-bold text-slate-700 mb-1">
                      Votre message *
                    </label>
                    <textarea
                      id="inquiry-message"
                      data-testid="inquiry-message-input"
                      rows={3}
                      required
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        setFormErrors((prev) => ({ ...prev, message: false }));
                      }}
                      placeholder={`Bonjour, je suis intéressé(e) par votre ${resolvedTitle}. Est-il toujours disponible ?`}
                      className={`w-full p-3 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                        formErrors.message ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                      }`}
                    />
                    {formErrors.message && (
                      <p className="text-[11px] text-red-600 mt-1">Message requis</p>
                    )}
                  </div>

                  {submitError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                      {submitError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => setInquiryOpen(false)}
                      className="h-10 px-4 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-slate-700 transition cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      data-testid="public-inquiry-submit-btn"
                      disabled={submitting}
                      className="h-10 px-5 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>{submitting ? 'Envoi...' : 'Envoyer la demande'}</span>
                    </button>
                  </div>
                </form>
              )}
            </section>
          )}
        </main>
      )}
    </div>
  );
};
