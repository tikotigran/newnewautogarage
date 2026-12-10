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
  Palette,
  Phone,
  Send,
  ShieldCheck,
  Store,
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
  formatFirstRegistrationDate,
  getPublicListingId,
  normalizeCritAir,
  normalizeWhatsappHref,
  PublicInquiryValidationErrors,
  validatePublicInquiryInput,
} from '../../utils/publicShowroomUtils';
import { useI18n } from '../../i18n/I18nContext';
import { getIntlLocale, Language, pickLocalized } from '../../utils/i18nUtils';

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

const PUBLIC_LANGS: { id: Language; label: string }[] = [
  { id: 'fr', label: 'FR' },
  { id: 'ru', label: 'RU' },
  { id: 'hy', label: 'HY' },
  { id: 'ka', label: 'KA' },
];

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
  onNavigateWorkspace,
  canReturnToWorkspace = false,
}) => {
  const { lang, setLang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const intlLocale = getIntlLocale(lang);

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
          : L(
              'Impossible d’envoyer la demande pour le moment.',
              'Не удалось отправить заявку. Попробуйте ещё раз.',
              'Հնարավոր չեղավ ուղարկել հարցումը։',
              'მოთხოვნის გაგზავნა ვერ მოხერხდა.'
            )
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
    : L('Véhicule', 'Автомобиль', 'Ավտոմեքենա', 'ავტომობილი');
  const formattedPrice =
    listing && listing.sellingPrice > 0
      ? `${listing.sellingPrice.toLocaleString(intlLocale)} €`
      : L('Prix sur demande', 'Цена по запросу', 'Գինը պայմանագրային', 'ფასი შეთანხმებით');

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

  const specs: {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    value: React.ReactNode;
  }[] = listing
    ? [
        {
          icon: Calendar,
          label: formattedFirstReg
            ? L('1ère MEC', '1-я рег.', 'Առաջին գրանցում', '1-ლი რეგ.')
            : L('Année', 'Год выпуска', 'Տարեթիվ', 'წელი'),
          value: formattedFirstReg || String(listing.year),
        },
        {
          icon: Gauge,
          label: L('Kilométrage', 'Пробег', 'Վազք', 'გარბენი'),
          value: `${listing.mileage.toLocaleString(intlLocale)} km`,
        },
        ...(listing.fuelType?.trim()
          ? [
              {
                icon: Fuel,
                label: L('Énergie', 'Топливо', 'Վառելիք', 'საწვავი'),
                value: listing.fuelType.trim(),
              },
            ]
          : []),
        ...(listing.transmission?.trim()
          ? [
              {
                icon: Cog,
                label: L('Boîte', 'КПП', 'Փոխանցումատուփ', 'გადაცემათა კოლოფი'),
                value: listing.transmission.trim(),
              },
            ]
          : []),
        ...(combinedPowerValue
          ? [
              {
                icon: Zap,
                label: L('Puissance', 'Мощность', 'Հզորություն', 'სიმძლავრე'),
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
          : listing.color?.trim()
          ? [
              {
                icon: Palette,
                label: L('Couleur', 'Цвет', 'Գույն', 'ფერი'),
                value: listing.color.trim(),
              },
            ]
          : []),
      ]
    : [];

  const technicalSpecRows: { key: string; label: string; value: React.ReactNode }[] = listing
    ? [
        ...(listing.brand?.trim()
          ? [{ key: 'brand', label: L('Marque', 'Марка', 'Մակնիշ', 'მარკა'), value: listing.brand.trim() }]
          : []),
        ...(listing.model?.trim()
          ? [{ key: 'model', label: L('Modèle', 'Модель', 'Մոդել', 'მოდელი'), value: listing.model.trim() }]
          : []),
        ...(versionText
          ? [
              {
                key: 'version',
                label: L('Version Constructeur', 'Версия производителя', 'Տարբերակ', 'ვერსია'),
                value: versionText,
              },
            ]
          : []),
        ...(rawFinitionText
          ? [
              {
                key: 'finition',
                label: L('Finition Constructeur', 'Комплектация', 'Համալրում', 'კომპლექტაცია'),
                value: rawFinitionText,
              },
            ]
          : []),
        ...(listing.year > 0
          ? [
              {
                key: 'year',
                label: L('Année modèle', 'Год выпуска', 'Տարեթիվ', 'წელი'),
                value: String(listing.year),
              },
            ]
          : []),
        ...(formattedFirstReg
          ? [
              {
                key: 'firstReg',
                label: L(
                  '1ère mise en circulation',
                  '1-я регистрация',
                  'Առաջին գրանցում',
                  'პირველი რეგისტრაცია'
                ),
                value: formattedFirstReg,
              },
            ]
          : []),
        ...(Number.isFinite(Number(listing.mileage)) && Number(listing.mileage) >= 0
          ? [
              {
                key: 'mileage',
                label: L('Kilométrage', 'Пробег', 'Վազք', 'გარბენი'),
                value: `${Number(listing.mileage).toLocaleString(intlLocale)} km`,
              },
            ]
          : []),
        ...(listing.fuelType?.trim()
          ? [
              {
                key: 'fuel',
                label: L('Énergie', 'Топливо', 'Վառելիք', 'საწვავი'),
                value: listing.fuelType.trim(),
              },
            ]
          : []),
        ...(listing.transmission?.trim()
          ? [
              {
                key: 'transmission',
                label: L('Boîte de vitesse', 'Коробка передач', 'Փոխանցումատուփ', 'გადაცემათა კოლოფი'),
                value: listing.transmission.trim(),
              },
            ]
          : []),
        ...(listing.bodyType?.trim()
          ? [
              {
                key: 'bodyType',
                label: L('Type de véhicule', 'Тип кузова', 'Թափքի տեսակ', 'ძარის ტიპი'),
                value: listing.bodyType.trim(),
              },
            ]
          : []),
        ...(listing.doors && listing.doors > 0
          ? [
              {
                key: 'doors',
                label: L('Nombre de portes', 'Количество дверей', 'Դռների քանակ', 'კარების რაოდენობა'),
                value: String(listing.doors),
              },
            ]
          : []),
        ...(listing.seats && listing.seats > 0
          ? [
              {
                key: 'seats',
                label: L('Nombre de places', 'Количество мест', 'Նստատեղեր', 'ადგილების რაოდენობა'),
                value: String(listing.seats),
              },
            ]
          : []),
        ...(powerDinValue
          ? [
              {
                key: 'powerHp',
                label: L('Puissance DIN', 'Мощность DIN', 'Հզորություն DIN', 'სიმძლავრე DIN'),
                value: powerDinValue,
              },
            ]
          : []),
        ...(powerFiscalValue
          ? [
              {
                key: 'fiscalPowerCv',
                label: L('Puissance fiscale', 'Налоговая мощность', 'Հարկային հզորություն', 'საგადასახადო სიმძლავრე'),
                value: powerFiscalValue,
              },
            ]
          : []),
        ...(listing.color?.trim()
          ? [
              {
                key: 'color',
                label: L('Couleur', 'Цвет', 'Գույն', 'ფერი'),
                value: listing.color.trim(),
              },
            ]
          : []),
        ...(normalizedCritAir !== undefined
          ? [
              {
                key: 'critAir',
                label: "Crit'Air",
                value: renderCritAirBadge(normalizedCritAir),
              },
            ]
          : []),
        ...(listing.warrantyMonths && listing.warrantyMonths > 0
          ? [
              {
                key: 'warranty',
                label: L('Garantie', 'Гарантия', 'Երաշխիք', 'გარანტია'),
                value: `${listing.warrantyMonths} ${L('mois', 'мес.', 'ամիս', 'თვე')}`,
              },
            ]
          : []),
      ]
    : [];

  return (
    <div
      data-testid="public-vehicle-detail-page"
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
              {garage?.title || listing?.garageTitle || L('Catalogue Auto Pro', 'Каталог авто', 'Կատալոգ', 'კატალოგი')}
            </span>
          </div>

          <nav className="flex items-center gap-4 sm:gap-6 shrink-0">
            <button
              type="button"
              onClick={onNavigateMarketplace}
              className="text-xs sm:text-sm font-semibold text-slate-700 hover:text-slate-950 transition inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer min-h-[40px]"
            >
              <Globe className="w-4 h-4 text-slate-500" />
              <span>{L('Catalogue global', 'Общий каталог', 'Ընդհանուր կատալոգ', 'საერთო კატალოგი')}</span>
            </button>

            {canReturnToWorkspace && onNavigateWorkspace && (
              <button
                type="button"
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
            {L('Chargement de la fiche...', 'Загрузка карточки автомобиля...', 'Բեռնվում է...', 'იტვირთება...')}
          </p>
        </main>
      ) : !listing ? (
        <main
          data-testid="public-vehicle-not-found"
          className="flex-1 flex items-center justify-center px-4 py-20"
        >
          <div className="max-w-md w-full bg-white border border-stone-200 rounded-2xl p-8 text-center shadow-xs space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-stone-100 text-slate-500 flex items-center justify-center mx-auto">
              <CarFront className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">
              {L(
                'Annonce introuvable ou retirée',
                'Объявление не найдено или снято с продажи',
                'Հայտարարությունը չի գտնվել',
                'განცხადება ვერ მოიძებნა ან მოხსნილია'
              )}
            </h1>
            <p className="text-sm text-slate-600">
              {L(
                'Ce véhicule a peut-être été vendu ou retiré par le vendeur.',
                'Возможно, автомобиль уже продан или снят с публикации продавцом.',
                'Հնարավոր է մեքենան արդեն վաճառվել է։',
                'შესაძლოა ავტომობილი უკვე გაყიდულია.'
              )}
            </p>
            <button
              type="button"
              data-testid="public-detail-back-btn"
              onClick={onBackToCatalogue}
              className="w-full h-11 px-5 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-sm font-bold transition cursor-pointer inline-flex items-center justify-center gap-2"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{L('Retour au catalogue', 'Назад к каталогу', 'Վերադառնալ կատալոգ', 'კატალոգში დაბრունება')}</span>
            </button>
          </div>
        </main>
      ) : (
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
          {/* Top Breadcrumb / Back Action */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              data-testid="public-detail-back-btn"
              onClick={onBackToCatalogue}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-white border border-stone-200 hover:border-stone-300 hover:bg-stone-50 text-xs sm:text-sm font-bold text-slate-800 transition cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>{L('Retour au catalogue', 'Назад к каталогу', 'Վերադառնալ կատալոգ', 'კატალոգში დაბრունება')}</span>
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
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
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
                    <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 gap-3 bg-stone-100">
                      <CarFront className="w-16 h-16 stroke-[1.4]" />
                      <span className="text-sm font-medium text-slate-500">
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
                        className="absolute left-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 hover:bg-white text-slate-900 shadow flex items-center justify-center transition cursor-pointer"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        aria-label={L('Photo suivante', 'Следующее фото', 'Հաջորդ նկարը', 'შემდეგი ფოტო')}
                        onClick={() => setPhotoIdx((i) => (i + 1) % photos.length)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-white/95 hover:bg-white text-slate-900 shadow flex items-center justify-center transition cursor-pointer"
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
                        className={`relative w-20 h-14 rounded-lg overflow-hidden shrink-0 border-2 transition cursor-pointer ${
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
            <div className="lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-3 lg:sticky lg:top-24 space-y-5">
              <section className="bg-white border border-stone-200 rounded-2xl p-6 shadow-xs space-y-5">
                <div className="space-y-1.5">
                  <h1
                    data-testid="public-detail-title"
                    className="text-2xl sm:text-3xl font-extrabold tracking-tight text-slate-950 leading-tight"
                  >
                    {resolvedTitle}
                  </h1>
                  {(versionText || finitionText) && (
                    <p
                      data-testid="public-detail-subtitle"
                      className="text-sm font-medium text-slate-600"
                    >
                      {[versionText, finitionText].filter(Boolean).join(' · ')}
                    </p>
                  )}
                </div>

                <div className="pt-1">
                  <p className="text-xs font-medium text-slate-500">
                    {L('Prix TTC', 'Стоимость автомобиля', 'Արժեք', 'ფასი')}
                  </p>
                  <p
                    data-testid="public-detail-price"
                    className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950 tabular-nums mt-0.5"
                  >
                    {formattedPrice}
                  </p>
                </div>

                {/* Specs Grid */}
                <dl
                  data-testid="public-detail-specs"
                  className="grid grid-cols-2 gap-x-4 gap-y-3.5 py-4 border-y border-stone-200"
                >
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

                {/* Seller Garage Block */}
                <div className="p-4 rounded-xl bg-stone-50 border border-stone-200 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        {L('Vendeur professionnel', 'Продавец', 'Վաճառող', 'გამყიდველი')}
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
                    className="w-full h-9 px-3 rounded-lg border border-stone-200 bg-white hover:bg-stone-100 text-xs font-bold text-slate-800 inline-flex items-center justify-center gap-1.5 transition cursor-pointer"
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
                </div>

                {/* Direct Contact CTAs */}
                <div className="space-y-2.5 pt-1">
                  <div className="flex flex-wrap gap-2">
                    {contactPhone && (
                      <a
                        href={`tel:${contactPhone.replace(/\s+/g, '')}`}
                        data-testid="public-detail-call-btn"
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
                        data-testid="public-detail-whatsapp-btn"
                        className="flex-1 min-w-[140px] h-11 px-4 rounded-xl text-sm font-bold bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center justify-center gap-2 transition"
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
                    className="w-full h-11 px-4 rounded-xl text-sm font-bold bg-[#0f172a] hover:bg-[#1e293b] text-white inline-flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Mail className="w-4 h-4 shrink-0" />
                    <span>
                      {L(
                        'Écrire au vendeur',
                        'Написать',
                        'Գրել վաճառողին',
                        'მიწერა გამყიდველს'
                      )}
                    </span>
                  </button>
                </div>
              </section>
            </div>

            {/* Technical Specifications Card (Carte Grise / La Centrale format) */}
            {technicalSpecRows.length > 0 && (
              <section
                data-testid="public-detail-technical-specs"
                className="lg:col-span-7 lg:col-start-1 bg-white border border-stone-200 rounded-2xl p-6 shadow-xs space-y-4"
              >
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {L(
                    'Caractéristiques techniques',
                    'Технические характеристики',
                    'Տեխնիկական բնութագիր',
                    'ტექნიკური მახასიათებლები'
                  )}
                </h2>
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8">
                  {technicalSpecRows.map((row) => (
                    <div
                      key={row.key}
                      data-testid={`public-detail-tech-row-${row.key}`}
                      className="flex items-center justify-between gap-4 py-2.5 border-b border-stone-100"
                    >
                      <dt className="text-xs sm:text-sm text-slate-500 shrink-0">{row.label}</dt>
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
              <section className="lg:col-span-7 lg:col-start-1 bg-white border border-stone-200 rounded-2xl p-6 shadow-xs space-y-2.5">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {L('Description du véhicule', 'Описание автомобиля', 'Նկարագրություն', 'ავტომობილის აღწერა')}
                </h2>
                <p className="text-sm sm:text-base leading-relaxed text-slate-700 whitespace-pre-line">
                  {listing.description}
                </p>
              </section>
            )}
          </div>

          {/* Inline Vehicle Inquiry Form */}
          {inquiryOpen && (
            <section
              ref={inquirySectionRef}
              data-testid="public-inquiry-section"
              className="bg-white border border-stone-200 rounded-2xl p-6 sm:p-8 shadow-sm max-w-3xl mx-auto space-y-5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-950">
                    {L(
                      'Contacter le vendeur pour ce véhicule',
                      'Написать продавцу по этому автомобилю',
                      'Գրել վաճառողին այս մեքենայի վերաբերյալ',
                      'მიწერა გამყიდველს ამ ავტომობილზე'
                    )}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {L(
                      'Les informations du véhicule sont automatiquement jointes à votre demande.',
                      'Данные автомобиля автоматически прикрепляются к вашему обращению.',
                      'Մեքենայի տվյալները ավտոմատ կցվում են Ձեր հարցմանը։',
                      'ავტომობილის მონაცემები ავტომატურად ერთვის თქვენს მოთხოვნას.'
                    )}
                  </p>
                </div>
              </div>

              {/* Auto-attached Compact Vehicle Banner */}
              <div
                data-testid="public-inquiry-vehicle-banner"
                className="flex items-center gap-3.5 p-3 rounded-xl bg-stone-50 border border-stone-200"
              >
                <div className="w-20 h-14 rounded-lg overflow-hidden bg-stone-200 shrink-0">
                  {photos[0] && !failedImages[0] ? (
                    <img
                      src={photos[0]}
                      alt={resolvedTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-slate-400">
                      <CarFront className="w-6 h-6" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-900 truncate">
                    {resolvedTitle}
                    {versionText ? ` · ${versionText}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                    {listing.year} · {listing.mileage.toLocaleString(intlLocale)} km
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm sm:text-base font-extrabold text-slate-950 tabular-nums">
                    {formattedPrice}
                  </p>
                </div>
              </div>

              {submittedSuccess ? (
                <div
                  data-testid="public-inquiry-success"
                  className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-3"
                >
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <span>
                      {L(
                        'Votre message a bien été envoyé au garage !',
                        'Ваше сообщение успешно отправлено в гараж!',
                        'Ձեր հաղորդագրությունը հաջողությամբ ուղարկվեց ավտոսրահին։',
                        'თქვენი შეტყობინება წარმატებით გაიგზավნა!'
                      )}
                    </span>
                  </div>
                  <p className="text-xs text-emerald-800">
                    {L(
                      `${listing.garageTitle} a reçu votre demande concernant ${resolvedTitle} et vous recontactera rapidement.`,
                      `${listing.garageTitle} получил вашу заявку по ${resolvedTitle} и скоро свяжется с вами.`,
                      `${listing.garageTitle}-ը ստացավ Ձեր հարցումը և շուտով կապ կհաստատի Ձեզ հետ։`,
                      `${listing.garageTitle}-მა მიიღო თქვენი მოთხოვნა და მალე დაგიკავშირდებათ.`
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubmittedSuccess(false)}
                    className="h-9 px-4 rounded-lg bg-white border border-emerald-300 text-xs font-bold text-emerald-900 hover:bg-emerald-100 transition cursor-pointer"
                  >
                    {L('Envoyer un autre message', 'Отправить ещё одно сообщение', 'Ուղարկել ևս մեկ նամակ', 'კიდევ ერთი შეტყობინების გაგზავნა')}
                  </button>
                </div>
              ) : (
                <form
                  data-testid="public-inquiry-form"
                  onSubmit={(e) => void handleSubmitInquiry(e)}
                  noValidate
                  className="space-y-4"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="inquiry-firstName" className="block text-xs font-bold text-slate-700 mb-1">
                        {L('Prénom *', 'Имя *', 'Անուն *', 'სახელი *')}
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
                        placeholder={L('Jean', 'Иван', 'Արամ', 'გიორგი')}
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                          formErrors.firstName ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                        }`}
                      />
                      {formErrors.firstName && (
                        <p className="text-[11px] text-red-600 mt-1">
                          {L('Prénom requis', 'Укажите имя', 'Անունը պարտադիր է', 'სახელი აუცილებელია')}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="inquiry-lastName" className="block text-xs font-bold text-slate-700 mb-1">
                        {L('Nom *', 'Фамилия *', 'Ազգանուն *', 'გვარი *')}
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
                        placeholder={L('Dupont', 'Петров', 'Սարգսյան', 'ბერიძე')}
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                          formErrors.lastName ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                        }`}
                      />
                      {formErrors.lastName && (
                        <p className="text-[11px] text-red-600 mt-1">
                          {L('Nom requis', 'Укажите фамилию', 'Ազգանունը պարտադիր է', 'გვარი აუცილებელია')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="inquiry-phone" className="block text-xs font-bold text-slate-700 mb-1">
                        {L('Téléphone *', 'Телефон *', 'Հեռախոս *', 'ტელეფონი *')}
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
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                          formErrors.phone ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                        }`}
                      />
                      {formErrors.phone && (
                        <p className="text-[11px] text-red-600 mt-1">
                          {L('Numéro de téléphone valide requis', 'Укажите корректный номер телефона', 'Մուտքագրեք հեռախոսահամար', 'მიუთითეთ სწორი ტელეფონის ნომერი')}
                        </p>
                      )}
                    </div>

                    <div>
                      <label htmlFor="inquiry-email" className="block text-xs font-bold text-slate-700 mb-1">
                        {L('E-mail (optionnel)', 'Email (необязательно)', 'Էլ․ փոստ (ոչ պարտադիր)', 'ელფოსტა (არასავალდებულო)')}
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
                        className={`w-full h-11 px-3.5 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                          formErrors.email ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                        }`}
                      />
                      {formErrors.email && (
                        <p className="text-[11px] text-red-600 mt-1">
                          {L('Adresse e-mail invalide', 'Некорректный email', 'Անվավեր էլ․ փոստ', 'არასწორი ელფოსტა')}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="inquiry-message" className="block text-xs font-bold text-slate-700 mb-1">
                      {L('Votre message *', 'Сообщение *', 'Հաղորդագրություն *', 'შეტყობინება *')}
                    </label>
                    <textarea
                      id="inquiry-message"
                      data-testid="inquiry-message-input"
                      rows={4}
                      required
                      value={message}
                      onChange={(e) => {
                        setMessage(e.target.value);
                        setFormErrors((prev) => ({ ...prev, message: false }));
                      }}
                      placeholder={L(
                        `Bonjour, je suis intéressé(e) par votre ${resolvedTitle}. Est-il toujours disponible ?`,
                        `Здравствуйте! Интересует ${resolvedTitle}. Подскажите, пожалуйста, автомобиль ещё в наличии?`,
                        `Բարև Ձեզ, հետաքրքրված եմ ${resolvedTitle}-ով։ Ավտոմեքենան դեռ առկա՞ է։`,
                        `გამარջობა, მაინტერესებს ${resolvedTitle}. კვლავ ხელმისაწვდომია?`
                      )}
                      className={`w-full p-3.5 rounded-xl border text-sm text-slate-900 bg-stone-50 focus:bg-white focus:outline-none ${
                        formErrors.message ? 'border-red-500' : 'border-stone-200 focus:border-slate-400'
                      }`}
                    />
                    {formErrors.message && (
                      <p className="text-[11px] text-red-600 mt-1">
                        {L('Message requis', 'Введите текст сообщения', 'Մուտքագրեք հաղորդագրությունը', 'შეიყვანეთ შეტყობინება')}
                      </p>
                    )}
                  </div>

                  {submitError && (
                    <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700">
                      {submitError}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => setInquiryOpen(false)}
                      className="h-11 px-4 rounded-xl border border-stone-200 bg-white hover:bg-stone-50 text-xs font-bold text-slate-700 transition cursor-pointer"
                    >
                      {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                    </button>
                    <button
                      type="submit"
                      data-testid="public-inquiry-submit-btn"
                      disabled={submitting}
                      className="h-11 px-6 rounded-xl bg-[#0f172a] hover:bg-[#1e293b] text-white text-sm font-bold inline-flex items-center gap-2 transition cursor-pointer disabled:opacity-60"
                    >
                      {submitting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Send className="w-4 h-4" />
                      )}
                      <span>
                        {submitting
                          ? L('Envoi...', 'Отправка...', 'Ուղարկվում է...', 'იგზავნება...')
                          : L('Envoyer la demande', 'Отправить заявку', 'Ուղարկել հարցումը', 'მოთხოვნის გაგზავნა')}
                      </span>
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
