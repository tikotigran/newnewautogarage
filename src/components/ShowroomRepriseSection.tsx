import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Trash2,
  X,
  ZoomIn,
} from 'lucide-react';
import { RepriseRequest, RepriseRequestStatus } from '../types/garage';
import {
  buildRepriseClientReplyMailtoUrl,
  buildRepriseClientWhatsappUrl,
  getRepriseConditionLabel,
  getReprisePreferredContactLabel,
  REPRISE_STATUS_OPTIONS,
} from '../utils/publicShowroomUtils';

export interface ShowroomRepriseSectionProps {
  repriseRequests: RepriseRequest[];
  showroomTitle: string;
  intlLocale: string;
  offerPriceDrafts: Record<string, string>;
  onOfferPriceDraftChange: (requestId: string, value: string) => void;
  savingRepriseId: string | null;
  confirmDeleteRepriseId: string | null;
  onSetConfirmDeleteRepriseId: (requestId: string | null) => void;
  onSaveOfferPrice: (req: RepriseRequest) => Promise<void> | void;
  onUpdateStatus: (req: RepriseRequest, nextStatus: RepriseRequestStatus) => Promise<void> | void;
  onDelete: (requestId: string) => Promise<void> | void;
  getStatusLabel: (status: RepriseRequestStatus) => string;
  getStatusBadgeClass: (status: RepriseRequestStatus) => string;
  L: (fr: string, ru: string, hy: string, ka: string) => string;
}

export const ShowroomRepriseSection: React.FC<ShowroomRepriseSectionProps> = ({
  repriseRequests,
  showroomTitle,
  intlLocale,
  offerPriceDrafts,
  onOfferPriceDraftChange,
  savingRepriseId,
  confirmDeleteRepriseId,
  onSetConfirmDeleteRepriseId,
  onSaveOfferPrice,
  onUpdateStatus,
  onDelete,
  getStatusLabel,
  getStatusBadgeClass,
  L,
}) => {
  const [selectedRepriseId, setSelectedRepriseId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const selectedRequest = useMemo(
    () => (selectedRepriseId ? repriseRequests.find((item) => item.id === selectedRepriseId) ?? null : null),
    [repriseRequests, selectedRepriseId]
  );

  const activePhotos = selectedRequest?.photoUrls ?? [];

  useEffect(() => {
    if (selectedRepriseId && !selectedRequest) {
      setSelectedRepriseId(null);
      setLightboxIndex(null);
    }
  }, [selectedRepriseId, selectedRequest]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    if (activePhotos.length === 0) {
      setLightboxIndex(null);
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLightboxIndex(null);
      } else if (event.key === 'ArrowRight' && activePhotos.length > 1) {
        setLightboxIndex((prev) => (prev === null ? 0 : (prev + 1) % activePhotos.length));
      } else if (event.key === 'ArrowLeft' && activePhotos.length > 1) {
        setLightboxIndex((prev) =>
          prev === null ? 0 : (prev - 1 + activePhotos.length) % activePhotos.length
        );
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, activePhotos.length]);

  const formatShortDate = (iso?: string): string => {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(intlLocale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  const formatDateTime = (iso?: string): string => {
    if (!iso) return '';
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString(intlLocale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const handleOpenRequest = (req: RepriseRequest) => {
    setSelectedRepriseId(req.id);
    setLightboxIndex(null);
    onSetConfirmDeleteRepriseId(null);
    if (req.status === 'new') {
      void onUpdateStatus(req, 'contacted');
    }
  };

  const handleBackToList = () => {
    setSelectedRepriseId(null);
    setLightboxIndex(null);
    onSetConfirmDeleteRepriseId(null);
  };

  if (selectedRequest) {
    const req = selectedRequest;
    const draftPriceStr = offerPriceDrafts[req.id] ?? '';
    const draftPriceNum =
      draftPriceStr.trim() !== '' && Number.isFinite(Number(draftPriceStr))
        ? Math.round(Number(draftPriceStr))
        : req.offeredPrice;
    const reqForTemplates: RepriseRequest = {
      ...req,
      ...(typeof draftPriceNum === 'number' && draftPriceNum >= 0
        ? { offeredPrice: draftPriceNum }
        : {}),
    };
    const replyMailtoUrl = buildRepriseClientReplyMailtoUrl(reqForTemplates, showroomTitle);
    const replyWhatsappUrl = buildRepriseClientWhatsappUrl(reqForTemplates, showroomTitle);
    const isSavingThis = savingRepriseId === req.id;
    const isConfirmingDelete = confirmDeleteRepriseId === req.id;
    const createdDateTimeLabel = formatDateTime(req.createdAt);

    const specItems: Array<{ label: string; value: string }> = [
      ...(req.version
        ? [
            {
              label: L('Version / Moteur', 'Версия / мотор', 'Տարբերակ / շարժիչ', 'ვერსია / ძრავა'),
              value: req.version,
            },
          ]
        : []),
      ...(req.bodyType
        ? [
            {
              label: L('Carrosserie', 'Кузов', 'Թափք', 'ძარა'),
              value: req.bodyType,
            },
          ]
        : []),
      {
        label: L('Carburant', 'Топливо', 'Վառելիք', 'საწვავი'),
        value: req.fuelType,
      },
      {
        label: L('Boîte de vitesses', 'КПП', 'Փոխանցման տուփ', 'გადაცემათა კოლოფი'),
        value: req.transmission,
      },
      ...(req.doors
        ? [
            {
              label: L('Portes', 'Двери', 'Դռներ', 'კარები'),
              value: req.doors,
            },
          ]
        : []),
      {
        label: L('Kilométrage', 'Пробег', 'Վազք', 'გარბენი'),
        value: `${req.mileage.toLocaleString(intlLocale)} km`,
      },
      {
        label: L('État général', 'Состояние', 'Վիճակ', 'მდგომარეობა'),
        value: getRepriseConditionLabel(req.condition),
      },
      ...(req.sellTimeline
        ? [
            {
              label: L('Délai de vente', 'Срок продажи', 'Վաճառքի ժամկետ', 'გაყიდვის ვადა'),
              value: req.sellTimeline,
            },
          ]
        : []),
      ...(createdDateTimeLabel
        ? [
            {
              label: L('Date de la demande', 'Дата заявки', 'Հայտի ամսաթիվ', 'მოთხოვნის თარიღი'),
              value: createdDateTimeLabel,
            },
          ]
        : []),
    ];

    return (
      <div
        data-testid="showroom-reprise-management-section"
        className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 shadow-sm space-y-5"
      >
        <div
          data-testid={`reprise-request-detail-${req.id}`}
          className="space-y-5"
        >
          {/* Back button */}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              data-testid="reprise-back-to-list-btn"
              onClick={handleBackToList}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span>
                {L(
                  'Retour à la liste des demandes',
                  'Назад к списку заявок',
                  'Վերադառնալ հայտերի ցանկ',
                  'მოთხოვნების სიაში დაბრუნება'
                )}
              </span>
            </button>
          </div>

          {/* Detail header: Title + Plate + Status */}
          <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[var(--border)]">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--foreground)]">
                {req.brand} {req.model} ({req.year})
              </h2>
              {req.licensePlate && (
                <span className="px-2 py-0.5 rounded-md bg-[var(--background)] border border-[var(--border)] text-xs font-mono font-bold text-[var(--foreground)]">
                  {req.licensePlate}
                </span>
              )}
              <span
                data-testid={`reprise-status-badge-${req.id}`}
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${getStatusBadgeClass(
                  req.status
                )}`}
              >
                {getStatusLabel(req.status)}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <select
                aria-label={L('Statut de la demande', 'Статус заявки', 'Կարգավիճակ', 'სტატუსი')}
                data-testid={`reprise-status-select-${req.id}`}
                disabled={isSavingThis}
                value={req.status}
                onChange={(e) =>
                  void onUpdateStatus(req, e.target.value as RepriseRequestStatus)
                }
                className="h-9 px-3 rounded-xl bg-[var(--background)] border border-[var(--border)] text-xs font-semibold text-[var(--foreground)] focus:outline-none focus:border-[var(--primary)] cursor-pointer"
              >
                {REPRISE_STATUS_OPTIONS.map((statusOpt) => (
                  <option key={statusOpt} value={statusOpt}>
                    {getStatusLabel(statusOpt)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Specifications Grid */}
          <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {specItems.map((spec) => (
              <div
                key={spec.label}
                className="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-1 min-w-0"
              >
                <dt className="text-[11px] font-medium text-[var(--muted-foreground)] truncate">
                  {spec.label}
                </dt>
                <dd
                  data-testid={
                    spec.label === L('Version / Moteur', 'Версия / мотор', 'Տարբերակ / շարժիչ', 'ვერსია / ძრავა')
                      ? `reprise-version-${req.id}`
                      : undefined
                  }
                  className="text-xs sm:text-sm font-semibold text-[var(--foreground)] break-words tabular-nums"
                >
                  {spec.value}
                </dd>
              </div>
            ))}
          </dl>

          {/* Uploaded Vehicle Photos Gallery */}
          {activePhotos.length > 0 && (
            <div data-testid={`reprise-photos-gallery-${req.id}`} className="space-y-2.5">
              <h3 className="text-xs font-bold text-[var(--muted-foreground)] uppercase tracking-wide">
                {L('Photos du véhicule', 'Фотографии автомобиля', 'Ավտոմեքենայի լուսանկարներ', 'ავტომობილის ფოტოები')}{' '}
                <span className="tabular-nums">({activePhotos.length})</span>
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
                {activePhotos.map((photoUrl, idx) => (
                  <button
                    key={`${photoUrl.slice(0, 48)}-${idx}`}
                    type="button"
                    data-testid={`reprise-photo-thumb-${idx}`}
                    aria-label={L(
                      `Agrandir la photo ${idx + 1}`,
                      `Открыть фото ${idx + 1} в полном размере`,
                      `Բացել լուսանկար ${idx + 1}-ը`,
                      `ფოტო ${idx + 1}-ის გახსნა`
                    )}
                    onClick={() => setLightboxIndex(idx)}
                    className="group relative aspect-[4/3] rounded-xl overflow-hidden bg-[var(--background)] border border-[var(--border)] hover:border-[var(--primary)] transition cursor-pointer focus:outline-none focus:ring-2 focus:ring-[var(--primary)]"
                  >
                    <img
                      src={photoUrl}
                      alt={`${req.brand} ${req.model} — ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                    <span className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition flex items-center justify-center">
                      <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition drop-shadow" />
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Client Comment */}
          {req.notes && (
            <div
              data-testid={`reprise-notes-${req.id}`}
              className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-1.5"
            >
              <h3 className="text-[11px] font-bold text-[var(--muted-foreground)] uppercase tracking-wide">
                {L(
                  'Commentaire du client',
                  'Комментарий клиента',
                  'Հաճախորդի մեկնաբանությունը',
                  'კლიენტის კომენტარი'
                )}
              </h3>
              <p className="text-xs sm:text-sm text-[var(--foreground)] whitespace-pre-line break-words leading-relaxed">
                {req.notes}
              </p>
            </div>
          )}

          {/* Client Contacts + Offered Price + Action Buttons */}
          <div className="p-4 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm sm:text-base font-bold text-[var(--foreground)]">
                    {req.clientName}
                  </span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--muted-foreground)]">
                    {L('Contact préféré :', 'Предпочитает:', 'Նախընտրելի կապ՝', 'სასურველი კავშირი:')}{' '}
                    <strong className="text-[var(--foreground)]">
                      {getReprisePreferredContactLabel(req.preferredContact)}
                    </strong>
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[var(--muted-foreground)] tabular-nums">
                  <span>{req.clientPhone}</span>
                  {req.clientEmail && <span className="break-all">{req.clientEmail}</span>}
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <div className="relative">
                  <input
                    type="number"
                    min={0}
                    step={50}
                    aria-label={L('Prix de reprise (€)', 'Цена выкупа €', 'Գնման գին €', 'გამოსყიდვის ფასი €')}
                    data-testid={`reprise-offered-price-input-${req.id}`}
                    value={draftPriceStr}
                    onChange={(e) => onOfferPriceDraftChange(req.id, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void onSaveOfferPrice(req);
                      }
                    }}
                    placeholder={L('Prix proposé €', 'Цена выкупа €', 'Գին €', 'ფასი €')}
                    className="w-36 h-9 pl-3 pr-6 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-bold text-[var(--foreground)] tabular-nums focus:outline-none focus:border-[var(--primary)]"
                  />
                  <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[var(--muted-foreground)] pointer-events-none">
                    €
                  </span>
                </div>
                <button
                  type="button"
                  data-testid={`reprise-save-price-btn-${req.id}`}
                  disabled={isSavingThis}
                  onClick={() => void onSaveOfferPrice(req)}
                  className="h-9 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-bold text-[var(--foreground)] transition cursor-pointer disabled:opacity-50"
                >
                  {isSavingThis ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    L('OK', 'Ок', 'Լավ', 'OK')
                  )}
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border)]">
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`tel:${req.clientPhone.replace(/\s+/g, '')}`}
                  data-testid={`reprise-call-btn-${req.id}`}
                  className="h-9 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] inline-flex items-center gap-1.5 transition"
                >
                  <Phone className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>{L('Appeler', 'Позвонить', 'Զանգել', 'დარეკვა')}</span>
                </a>

                {replyMailtoUrl ? (
                  <a
                    href={replyMailtoUrl}
                    data-testid={`reprise-email-btn-${req.id}`}
                    className="h-9 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] inline-flex items-center gap-1.5 transition"
                  >
                    <Mail className="w-3.5 h-3.5 text-sky-500" />
                    <span>
                      {L(
                        'Répondre par Email',
                        'Ответить по Email',
                        'Պատասխանել Email-ով',
                        'პასუხი Email-ით'
                      )}
                    </span>
                  </a>
                ) : (
                  <span
                    title={L('Email non renseigné par le client', 'Клиент не указал Email', 'Email չկա', 'Email არ არის')}
                    className="h-9 px-3.5 rounded-xl bg-[var(--surface-muted)] border border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)] inline-flex items-center gap-1.5 opacity-60 cursor-not-allowed"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>
                      {L(
                        'Répondre par Email',
                        'Ответить по Email',
                        'Պատասխանել Email-ով',
                        'პასუხი Email-ით'
                      )}
                    </span>
                  </span>
                )}

                {replyWhatsappUrl && (
                  <a
                    href={replyWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid={`reprise-whatsapp-btn-${req.id}`}
                    className="h-9 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold inline-flex items-center gap-1.5 transition"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </a>
                )}
              </div>

              {isConfirmingDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid={`reprise-confirm-delete-btn-${req.id}`}
                    disabled={isSavingThis}
                    onClick={() => {
                      void onDelete(req.id);
                      setSelectedRepriseId(null);
                    }}
                    className="h-9 px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    {L('Confirmer la suppression', 'Подтвердить удаление', 'Հաստատել', 'დადასტურება')}
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetConfirmDeleteRepriseId(null)}
                    className="h-9 px-3 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                  >
                    {L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid={`reprise-delete-btn-${req.id}`}
                  onClick={() => onSetConfirmDeleteRepriseId(req.id)}
                  className="h-9 px-3 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:bg-red-500/10 hover:border-red-500/30 hover:text-red-500 text-[var(--muted-foreground)] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{L('Supprimer la demande', 'Удалить заявку', 'Ջնջել հայտը', 'მოთხოვნის წაშლა')}</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Full-size Photo Lightbox */}
        {lightboxIndex !== null && activePhotos[lightboxIndex] && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={L('Aperçu photo', 'Просмотр фотографии', 'Լուսանկարի դիտում', 'ფოტოს ნახვა')}
            data-testid="reprise-photo-lightbox"
            onClick={() => setLightboxIndex(null)}
            className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-4"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-4xl w-full flex flex-col items-center gap-3"
            >
              <div className="w-full flex items-center justify-between text-white/90 text-xs font-semibold tabular-nums">
                <span>
                  {req.brand} {req.model} ({req.year}) · {lightboxIndex + 1} / {activePhotos.length}
                </span>
                <button
                  type="button"
                  data-testid="reprise-lightbox-close-btn"
                  aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
                  onClick={() => setLightboxIndex(null)}
                  className="w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white inline-flex items-center justify-center transition cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="relative w-full flex items-center justify-center">
                {activePhotos.length > 1 && (
                  <button
                    type="button"
                    aria-label={L('Photo précédente', 'Предыдущее фото', 'Նախորդը', 'წინა')}
                    onClick={() =>
                      setLightboxIndex((lightboxIndex - 1 + activePhotos.length) % activePhotos.length)
                    }
                    className="absolute left-2 z-10 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white inline-flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}

                <img
                  src={activePhotos[lightboxIndex]}
                  alt={`${req.brand} ${req.model} — ${lightboxIndex + 1}`}
                  className="max-h-[78vh] max-w-full rounded-xl object-contain shadow-2xl"
                />

                {activePhotos.length > 1 && (
                  <button
                    type="button"
                    aria-label={L('Photo suivante', 'Следующее фото', 'Հաջորդը', 'შემდეგი')}
                    onClick={() => setLightboxIndex((lightboxIndex + 1) % activePhotos.length)}
                    className="absolute right-2 z-10 w-10 h-10 rounded-full bg-black/60 hover:bg-black/80 text-white inline-flex items-center justify-center transition cursor-pointer"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      data-testid="showroom-reprise-management-section"
      className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 sm:p-5 shadow-sm space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm sm:text-base font-bold text-[var(--foreground)]">
            {L(
              'Demandes d’estimation & reprise clients',
              'Заявки клиентов на оценку и выкуп (Reprise)',
              'Հաճախորդների Reprise հայտերը',
              'მომხმარებელთა Reprise მოთხოვნები'
            )}{' '}
            <span className="text-xs font-semibold text-[var(--muted-foreground)] tabular-nums">
              ({repriseRequests.length})
            </span>
          </h2>
          <p className="text-xs text-[var(--muted-foreground)] mt-0.5">
            {L(
              'Cliquez sur une demande pour consulter sa fiche complète, ses photos et répondre au client.',
              'Нажмите на заявку, чтобы открыть подробную карточку, фотографии и контакты клиента.',
              'Սեղմեք հայտի վրա՝ մանրամասները և լուսանկարները դիտելու համար։',
              'დააწკაპუნეთ მოთხოვნაზე დეტალებისა და ფოტოების სანახავად.'
            )}
          </p>
        </div>
      </div>

      {repriseRequests.length === 0 ? (
        <div
          data-testid="showroom-reprise-empty"
          className="p-6 rounded-xl bg-[var(--background)] border border-dashed border-[var(--border)] text-center space-y-2"
        >
          <ArrowRightLeft className="w-7 h-7 text-[var(--muted-foreground)] mx-auto opacity-70" />
          <p className="text-sm font-semibold text-[var(--foreground)]">
            {L(
              'Aucune demande de reprise pour le moment',
              'Заявок на выкуп (Reprise) пока нет',
              'Reprise հայտեր դեռ չկան',
              'Reprise მოთხოვნები ჯერ არ არის'
            )}
          </p>
          <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
            {L(
              'Dès qu’un client soumettra le formulaire « Reprise » sur votre site public, sa demande apparaîtra ici.',
              'Как только клиент заполнит форму оценки на вашем публичном сайте, заявка сразу появится здесь.',
              'Երբ հաճախորդը լրացնի ձևը կայքում, հայտը կհայտնվի այստեղ։',
              'როგორც კი კლიენტი შეავსებს ფორმას საიტზე, მოთხოვნა აქ გამოჩნდება.'
            )}
          </p>
        </div>
      ) : (
        <div
          data-testid="reprise-requests-list"
          className="rounded-xl border border-[var(--border)] bg-[var(--background)] divide-y divide-[var(--border)] overflow-hidden"
        >
          {repriseRequests.map((req) => {
            const isNew = req.status === 'new';
            const createdLabel = formatShortDate(req.createdAt);
            const hasOfferedPrice = !isNew && typeof req.offeredPrice === 'number';

            return (
              <button
                key={req.id}
                type="button"
                data-testid={`reprise-request-row-${req.id}`}
                onClick={() => handleOpenRequest(req)}
                className="w-full text-left px-3.5 sm:px-4 py-3 flex items-center justify-between gap-3 hover:bg-[var(--surface-muted)]/70 transition cursor-pointer"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {isNew && (
                    <span
                      data-testid={`reprise-new-badge-${req.id}`}
                      className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[11px] font-extrabold uppercase tracking-wide shrink-0"
                    >
                      New
                    </span>
                  )}
                  <span
                    className={`text-sm truncate ${
                      isNew
                        ? 'font-bold text-[var(--foreground)]'
                        : 'font-medium text-[var(--foreground)]'
                    }`}
                  >
                    {req.brand} {req.model} ({req.year})
                  </span>
                </div>

                <div className="flex items-center gap-3 sm:gap-4 shrink-0 text-xs tabular-nums">
                  <span className="text-[var(--muted-foreground)] whitespace-nowrap">
                    {req.mileage.toLocaleString(intlLocale)} km
                  </span>
                  {hasOfferedPrice && (
                    <span
                      data-testid={`reprise-row-price-${req.id}`}
                      className="font-bold text-emerald-600 dark:text-emerald-400 whitespace-nowrap"
                    >
                      {req.offeredPrice!.toLocaleString(intlLocale)} €
                    </span>
                  )}
                  {createdLabel && (
                    <span className="text-[11px] sm:text-xs text-[var(--muted-foreground)] whitespace-nowrap">
                      {createdLabel}
                    </span>
                  )}
                  <ChevronRight className="w-4 h-4 text-[var(--muted-foreground)] opacity-60 shrink-0" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
