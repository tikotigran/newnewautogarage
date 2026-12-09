import React, { useState, useEffect } from 'react';
import {
  X,
  Phone,
  MessageCircle,
  Mail,
  MapPin,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  CarFront,
  Calendar,
  Gauge,
  Fuel,
  Cog,
  Zap,
  Palette,
} from 'lucide-react';
import { PublicVehicleListing } from '../../types/garage';
import { useI18n } from '../../i18n/I18nContext';
import { getIntlLocale, pickLocalized } from '../../utils/i18nUtils';
import { normalizeWhatsappHref } from '../../utils/publicShowroomUtils';

interface PublicVehicleModalProps {
  listing: PublicVehicleListing | null;
  accentColor?: string;
  showGarageLink?: boolean;
  onOpenGarageShowroom?: (slug: string) => void;
  onClose: () => void;
}

export const PublicVehicleModal: React.FC<PublicVehicleModalProps> = ({
  listing,
  accentColor = '#1E3A5F',
  showGarageLink = false,
  onOpenGarageShowroom,
  onClose,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const intlLocale = getIntlLocale(lang);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setPhotoIdx(0);
    setFailedImages({});
  }, [listing?.vehicleId]);

  useEffect(() => {
    if (!listing) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [listing, onClose]);

  if (!listing) return null;

  const photos = listing.photos || [];
  const hasPhoto = photos.length > 0 && !failedImages[photoIdx];
  const whatsappHref = normalizeWhatsappHref(listing.garageWhatsapp || listing.garagePhone);
  const formattedPrice =
    listing.sellingPrice > 0
      ? `${listing.sellingPrice.toLocaleString(intlLocale)} €`
      : L('Prix sur demande', 'Цена по запросу', 'Գինը պայմանագրային', 'ფასი შეთანხმებით');

  const specs = [
    {
      icon: Calendar,
      label: L('Année', 'Год выпуска', 'Տարեթիվ', 'წელი'),
      value: String(listing.year),
    },
    {
      icon: Gauge,
      label: L('Kilométrage', 'Пробег', 'Վազք', 'გარბენი'),
      value: `${listing.mileage.toLocaleString(intlLocale)} km`,
    },
    ...(listing.fuelType
      ? [
          {
            icon: Fuel,
            label: L('Énergie', 'Топливо', 'Վառելիք', 'საწვავი'),
            value: listing.fuelType,
          },
        ]
      : []),
    ...(listing.transmission
      ? [
          {
            icon: Cog,
            label: L('Boîte', 'КПП', 'Փոխանցումատուփ', 'გადაცემათა კოლოფი'),
            value: listing.transmission,
          },
        ]
      : []),
    ...(listing.powerHp
      ? [
          {
            icon: Zap,
            label: L('Puissance', 'Мощность', 'Հզորություն', 'სიმძლავრე'),
            value: `${listing.powerHp} ch`,
          },
        ]
      : []),
    ...(listing.color
      ? [
          {
            icon: Palette,
            label: L('Couleur', 'Цвет', 'Գույն', 'ფერი'),
            value: listing.color,
          },
        ]
      : []),
  ];

  return (
    <div
      data-testid="public-vehicle-modal"
      role="dialog"
      aria-modal="true"
      aria-label={`${listing.brand} ${listing.model}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 backdrop-blur-xs p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl bg-white text-slate-900 rounded-2xl shadow-2xl border border-stone-200 overflow-hidden my-auto">
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-stone-200 bg-stone-50/70">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 truncate">
              {listing.brand} {listing.model}
              {listing.commercialDesignation ? ` · ${listing.commercialDesignation}` : ''}
            </h2>
            <p className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
              <span className="font-medium text-slate-700">{listing.garageTitle}</span>
              {(listing.garageCity || listing.garagePostalCode) && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    {[listing.garagePostalCode, listing.garageCity].filter(Boolean).join(' ')}
                  </span>
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            data-testid="public-vehicle-modal-close"
            onClick={onClose}
            aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
            className="w-10 h-10 rounded-xl border border-stone-200 bg-white hover:bg-stone-100 text-slate-700 flex items-center justify-center transition shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12">
          {/* Left: Gallery */}
          <div className="lg:col-span-7 bg-stone-100 flex flex-col">
            <div className="relative aspect-[4/3] w-full bg-stone-200 overflow-hidden">
              {hasPhoto ? (
                <img
                  src={photos[photoIdx]}
                  alt={`${listing.brand} ${listing.model}`}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedImages((prev) => ({ ...prev, [photoIdx]: true }))}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-2 bg-stone-100">
                  <CarFront className="w-14 h-14 stroke-[1.5]" />
                  <span className="text-xs font-medium text-slate-500">
                    {listing.brand} {listing.model}
                  </span>
                </div>
              )}

              {photos.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label={L('Photo précédente', 'Предыдущее фото', 'Նախորդ նկարը', 'წინა ფოტო')}
                    onClick={() => setPhotoIdx((i) => (i - 1 + photos.length) % photos.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    aria-label={L('Photo suivante', 'Следующее фото', 'Հաջորդ նկարը', 'შემდეგი ფოტო')}
                    onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-md bg-slate-950/75 text-white text-xs font-semibold tabular-nums">
                    {photoIdx + 1} / {photos.length}
                  </div>
                </>
              )}
            </div>

            {photos.length > 1 && (
              <div className="p-3 bg-white border-t border-stone-200 flex items-center gap-2 overflow-x-auto">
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

          {/* Right: Price, Clean Specs & Seller Contact */}
          <div className="lg:col-span-5 p-5 sm:p-6 flex flex-col justify-between gap-5">
            <div className="space-y-5">
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {L('Prix TTC', 'Стоимость автомобиля', 'Արժեք', 'ფასი')}
                </p>
                <p
                  data-testid="public-vehicle-modal-price"
                  className="text-3xl font-extrabold tracking-tight text-slate-950 tabular-nums mt-0.5"
                >
                  {formattedPrice}
                </p>
              </div>

              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 py-4 border-y border-stone-200">
                {specs.map((spec) => {
                  const Icon = spec.icon;
                  return (
                    <div key={spec.label} className="space-y-0.5">
                      <dt className="text-[11px] text-slate-500 flex items-center gap-1.5">
                        <Icon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{spec.label}</span>
                      </dt>
                      <dd className="text-sm font-semibold text-slate-900 tabular-nums">
                        {spec.value}
                      </dd>
                    </div>
                  );
                })}
              </dl>

              {listing.description && (
                <div className="space-y-1.5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {L('Description', 'Описание', 'Նկարագրություն', 'აღწერა')}
                  </h3>
                  <p className="text-sm leading-relaxed text-slate-700 whitespace-pre-line">
                    {listing.description}
                  </p>
                </div>
              )}
            </div>

            {/* Direct Seller Contact Actions */}
            <div className="space-y-2.5 pt-2">
              <div className="flex flex-wrap gap-2">
                {listing.garagePhone && (
                  <a
                    href={`tel:${listing.garagePhone.replace(/\s+/g, '')}`}
                    data-testid="public-modal-call-btn"
                    style={{ backgroundColor: accentColor }}
                    className="flex-1 min-w-[140px] h-11 px-4 rounded-xl text-sm font-bold text-white inline-flex items-center justify-center gap-2 hover:opacity-90 transition"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>{L('Appeler', 'Позвонить', 'Զանգահարել', 'დარეკვა')}</span>
                  </a>
                )}

                {whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="public-modal-whatsapp-btn"
                    className="flex-1 min-w-[140px] h-11 px-4 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-2 transition"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0" />
                    <span>WhatsApp</span>
                  </a>
                )}

                {listing.garageEmail && (
                  <a
                    href={`mailto:${listing.garageEmail}?subject=${encodeURIComponent(
                      `${listing.brand} ${listing.model} (${listing.year})`
                    )}`}
                    data-testid="public-modal-email-btn"
                    className="w-full h-11 px-4 rounded-xl text-sm font-semibold border border-stone-300 bg-white hover:bg-stone-50 text-slate-800 inline-flex items-center justify-center gap-2 transition"
                  >
                    <Mail className="w-4 h-4 shrink-0 text-slate-500" />
                    <span>{listing.garageEmail}</span>
                  </a>
                )}
              </div>

              {showGarageLink && onOpenGarageShowroom && (
                <button
                  type="button"
                  data-testid="public-modal-garage-link"
                  onClick={() => onOpenGarageShowroom(listing.garageSlug)}
                  className="w-full h-11 px-4 rounded-xl text-xs font-bold border border-stone-200 bg-stone-50 hover:bg-stone-100 text-slate-800 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <span>
                    {L(
                      `Voir tout le stock de ${listing.garageTitle}`,
                      `Все автомобили гаража ${listing.garageTitle}`,
                      `Տեսնել ${listing.garageTitle}-ի բոլոր մեքենաները`,
                      `${listing.garageTitle}-ის ყველა ავტომობილი`
                    )}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
