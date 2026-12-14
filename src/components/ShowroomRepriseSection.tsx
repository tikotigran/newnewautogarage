import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRightLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Mail,
  MessageCircle,
  Phone,
  Save,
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
  getRepriseStatusFilterGroup,
  matchesRepriseStatusFilter,
  REPRISE_MANUAL_STATUS_OPTIONS,
  RepriseStatusFilterGroup,
} from '../utils/publicShowroomUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

export interface ShowroomRepriseSectionProps {
  repriseRequests: RepriseRequest[];
  showroomTitle: string;
  intlLocale: string;
  offerPriceDrafts: Record<string, string>;
  onOfferPriceDraftChange: (requestId: string, value: string) => void;
  internalNoteDrafts: Record<string, string>;
  onInternalNoteDraftChange: (requestId: string, value: string) => void;
  savingRepriseId: string | null;
  confirmDeleteRepriseId: string | null;
  onSetConfirmDeleteRepriseId: (requestId: string | null) => void;
  onSaveOfferPrice: (req: RepriseRequest) => Promise<void> | void;
  onSaveInternalNote: (req: RepriseRequest) => Promise<void> | void;
  onUpdateStatus: (req: RepriseRequest, nextStatus: RepriseRequestStatus) => Promise<void> | void;
  onDelete: (requestId: string) => Promise<void> | void;
  getStatusLabel: (status: RepriseRequestStatus) => string;
  getStatusBadgeClass: (status: RepriseRequestStatus) => string;
  L: (fr: string, ru: string, hy: string, ka: string) => string;
}

function getManualStatusButtonClass(
  status: RepriseRequestStatus,
  isActive: boolean
): string {
  if (!isActive) {
    switch (status) {
      case 'bought':
        return 'bg-[var(--card)] border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/10 hover:text-[var(--primary)]';
      case 'client_refused':
        return 'bg-[var(--card)] border-[var(--border)] text-[var(--foreground)] hover:border-[var(--ag-expense-color)]/50 hover:bg-[var(--ag-expense-color)]/10 hover:text-[var(--ag-expense-color)]';
      case 'not_interested':
        return 'bg-[var(--card)] border-[var(--border)] text-[var(--muted-foreground)] hover:border-[var(--border)] hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]';
      case 'thinking':
        return 'bg-[var(--card)] border-[var(--border)] text-[var(--foreground)] hover:border-[var(--primary)]/50 hover:bg-[var(--primary)]/10 hover:text-[var(--primary)]';
      case 'contacted':
        return 'bg-[var(--card)] border-[var(--border)] text-[var(--foreground)] hover:border-[var(--ag-info-color)]/50 hover:bg-[var(--ag-info-color)]/10 hover:text-[var(--ag-info-color)]';
      case 'waiting_call':
      default:
        return 'bg-[var(--card)] border-[var(--border)] text-[var(--foreground)] hover:border-[var(--warning)]/50 hover:bg-[var(--warning)]/10 hover:text-[var(--warning)]';
    }
  }

  switch (status) {
    case 'bought':
      return 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-xs';
    case 'client_refused':
      return 'bg-red-600 text-white border-red-600 shadow-xs';
    case 'not_interested':
      return 'bg-[var(--foreground)] text-[var(--background)] border-[var(--foreground)] shadow-xs';
    case 'thinking':
      return 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)] font-bold shadow-xs';
    case 'contacted':
      return 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)] font-bold shadow-xs';
    case 'waiting_call':
    default:
      return 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)] font-bold shadow-xs';
  }
}

export const ShowroomRepriseSection: React.FC<ShowroomRepriseSectionProps> = ({
  repriseRequests,
  showroomTitle,
  intlLocale,
  offerPriceDrafts,
  onOfferPriceDraftChange,
  internalNoteDrafts,
  onInternalNoteDraftChange,
  savingRepriseId,
  confirmDeleteRepriseId,
  onSetConfirmDeleteRepriseId,
  onSaveOfferPrice,
  onSaveInternalNote,
  onUpdateStatus,
  onDelete,
  getStatusLabel,
  getStatusBadgeClass,
  L,
}) => {
  const [selectedRepriseId, setSelectedRepriseId] = useState<string | null>(null);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [statusFilter, setStatusFilter] = useState<RepriseStatusFilterGroup>('all');
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);
  const [savedNoteId, setSavedNoteId] = useState<string | null>(null);

  const selectedRequest = useMemo(
    () => (selectedRepriseId ? repriseRequests.find((item) => item.id === selectedRepriseId) ?? null : null),
    [repriseRequests, selectedRepriseId]
  );

  const filterCounts = useMemo(() => {
    const counts = {
      all: repriseRequests.length,
      waiting: 0,
      in_progress: 0,
      closed: 0,
    };
    for (const item of repriseRequests) {
      counts[getRepriseStatusFilterGroup(item.status)] += 1;
    }
    return counts;
  }, [repriseRequests]);

  const filteredRequests = useMemo(
    () => repriseRequests.filter((item) => matchesRepriseStatusFilter(item.status, statusFilter)),
    [repriseRequests, statusFilter]
  );

  const activePhotos = selectedRequest?.photoUrls ?? [];

  useBodyScrollLock(lightboxIndex !== null && Boolean(activePhotos[lightboxIndex]));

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
    setCopiedPhoneId(null);
    setSavedNoteId(null);
    onSetConfirmDeleteRepriseId(null);
    // Automatically move unseen requests ('new') to 'waiting_call' on first open
    if (req.status === 'new') {
      void onUpdateStatus(req, 'waiting_call');
    }
  };

  const handleBackToList = () => {
    setSelectedRepriseId(null);
    setLightboxIndex(null);
    setCopiedPhoneId(null);
    setSavedNoteId(null);
    onSetConfirmDeleteRepriseId(null);
  };

  const handleCopyPhone = async (requestId: string, phone: string) => {
    const cleanPhone = (phone || '').trim();
    if (!cleanPhone) return;

    const fallbackCopyText = (): boolean => {
      try {
        const el = document.createElement('textarea');
        el.value = cleanPhone;
        el.setAttribute('readonly', 'true');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        el.style.left = '-9999px';
        document.body.appendChild(el);
        el.select();
        el.setSelectionRange(0, cleanPhone.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(el);
        return ok;
      } catch {
        return false;
      }
    };

    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(cleanPhone);
        copied = true;
      } else {
        copied = fallbackCopyText();
      }
    } catch {
      copied = fallbackCopyText();
    }

    if (copied) {
      setCopiedPhoneId(requestId);
      window.setTimeout(() => {
        setCopiedPhoneId((prev) => (prev === requestId ? null : prev));
      }, 2000);
    }
  };

  const handleSaveNoteClick = async (req: RepriseRequest) => {
    await onSaveInternalNote(req);
    setSavedNoteId(req.id);
    window.setTimeout(() => {
      setSavedNoteId((prev) => (prev === req.id ? null : prev));
    }, 2000);
  };

  if (selectedRequest) {
    const req = selectedRequest;
    const draftPriceStr = offerPriceDrafts[req.id] ?? '';
    const draftNoteStr = internalNoteDrafts[req.id] ?? req.internalNote ?? '';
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
    const isPhoneCopied = copiedPhoneId === req.id;
    const isNoteSaved = savedNoteId === req.id;
    const createdDateTimeLabel = formatDateTime(req.createdAt);

    const plateLabel = (req.licensePlate || '').trim();

    const specItems: Array<{ label: string; value: string }> = [
      {
        label: L('Immatriculation', 'Госномер', 'Պետհամարանիշ', 'სახელმწიფო ნომერი'),
        value: plateLabel || '—',
      },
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

          {/* Detail header: Title + Plate + Active Status */}
          <div className="space-y-3 pb-4 border-b border-[var(--border)]">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--foreground)]">
                {req.brand} {req.model} ({req.year})
              </h2>
              <span
                data-testid={`reprise-plate-badge-${req.id}`}
                className="px-2.5 py-0.5 rounded-md bg-[var(--background)] border border-[var(--border)] text-xs font-mono font-bold tracking-wider text-[var(--foreground)]"
              >
                {plateLabel || '—'}
              </span>
              <span
                data-testid={`reprise-status-badge-${req.id}`}
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-md border ${getStatusBadgeClass(
                  req.status
                )}`}
              >
                {getStatusLabel(req.status)}
              </span>
            </div>

            {/* 1-Click Manual Status Switcher Bar */}
            <div
              data-testid="reprise-status-switcher"
              className="flex flex-wrap items-center gap-1.5"
            >
              {REPRISE_MANUAL_STATUS_OPTIONS.map((statusOpt) => {
                const isActive = req.status === statusOpt;
                return (
                  <button
                    key={statusOpt}
                    type="button"
                    aria-pressed={isActive}
                    data-testid={`reprise-status-btn-${statusOpt}`}
                    disabled={isSavingThis}
                    onClick={() => void onUpdateStatus(req, statusOpt)}
                    className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60 ${getManualStatusButtonClass(
                      statusOpt,
                      isActive
                    )}`}
                  >
                    {isActive && <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />}
                    <span>{getStatusLabel(statusOpt)}</span>
                  </button>
                );
              })}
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

          {/* Client Contacts + Copy Phone + Offered Price + Action Buttons */}
          <div className="p-4 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="space-y-2 min-w-0">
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

                {/* Large Phone Number + Copy Button (no tel: link) */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    data-testid={`reprise-client-phone-${req.id}`}
                    className="inline-flex items-center gap-2 text-base sm:text-lg font-extrabold tracking-wide text-[var(--foreground)] tabular-nums"
                  >
                    <Phone className="w-4 h-4 text-[var(--primary)] shrink-0" />
                    <span>{req.clientPhone}</span>
                  </span>
                  <button
                    type="button"
                    data-testid={`reprise-copy-phone-btn-${req.id}`}
                    onClick={() => void handleCopyPhone(req.id, req.clientPhone)}
                    className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                      isPhoneCopied
                        ? 'bg-[var(--ag-profit-color)]/15 border-[var(--ag-profit-color)]/40 text-[var(--ag-profit-color)]'
                        : 'bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)] text-[var(--foreground)]'
                    }`}
                  >
                    {isPhoneCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 shrink-0" />
                        <span>{L('Copié', 'Скопировано', 'Պատճենված է', 'დაკოპირდა')}</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {L('Copier le numéro', 'Скопировать номер', 'Պատճենել համարը', 'ნომრის კოპირება')}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                {req.clientEmail && (
                  <div className="text-xs sm:text-sm text-[var(--muted-foreground)] break-all">
                    {req.clientEmail}
                  </div>
                )}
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
                {replyMailtoUrl ? (
                  <a
                    href={replyMailtoUrl}
                    data-testid={`reprise-email-btn-${req.id}`}
                    className="h-9 px-3.5 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] inline-flex items-center gap-1.5 transition"
                  >
                    <Mail className="w-3.5 h-3.5 text-[var(--ag-info-color)]" />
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
                    className="h-9 px-3.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold inline-flex items-center gap-1.5 transition"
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
                  className="h-9 px-3 rounded-xl bg-[var(--card)] border border-[var(--border)] hover:bg-[var(--ag-expense-color)]/10 hover:border-[var(--ag-expense-color)]/30 hover:text-[var(--ag-expense-color)] text-[var(--muted-foreground)] text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{L('Supprimer la demande', 'Удалить заявку', 'Ջնջել հայտը', 'მოთხოვნის წაშლა')}</span>
                </button>
              )}
            </div>
          </div>

          {/* Internal Garage Manager Note */}
          <div
            data-testid={`reprise-internal-note-section-${req.id}`}
            className="p-4 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor={`reprise-internal-note-${req.id}`}
                className="text-xs font-bold text-[var(--foreground)] uppercase tracking-wide"
              >
                {L(
                  'Note interne du garage',
                  'Внутренняя заметка гаража',
                  'Ավտոսրահի ներքին նշում',
                  'ავტოსახლის შიდა შენიშვნა'
                )}
              </label>
              <span className="text-[11px] text-[var(--muted-foreground)] tabular-nums">
                {draftNoteStr.length}/2000
              </span>
            </div>
            <textarea
              id={`reprise-internal-note-${req.id}`}
              data-testid={`reprise-internal-note-input-${req.id}`}
              rows={3}
              maxLength={2000}
              value={draftNoteStr}
              onChange={(e) => onInternalNoteDraftChange(req.id, e.target.value)}
              placeholder={L(
                "Compte-rendu d'appel, état réel constaté, prix convenu avec le client...",
                'Итоги звонка с клиентом, замечания после осмотра, договорённость по цене...',
                'Զանգի արդյունքներ, զննման մանրամասներ, համաձայնեցված գին...',
                'ზარის შედეგები, დათვალიერების დეტალები, შეთანხმებული ფასი...'
              )}
              className="w-full px-3 py-2.5 rounded-xl bg-[var(--card)] border border-[var(--border)] text-xs sm:text-sm text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)] resize-y"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid={`reprise-save-note-btn-${req.id}`}
                disabled={isSavingThis}
                onClick={() => void handleSaveNoteClick(req)}
                className={`h-9 px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition cursor-pointer disabled:opacity-50 ${
                  isNoteSaved
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                    : 'bg-[var(--card)] border-[var(--border)] hover:border-[var(--primary)] text-[var(--foreground)]'
                }`}
              >
                {isSavingThis ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isNoteSaved ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                <span>
                  {isNoteSaved
                    ? L('Enregistrée', 'Сохранено', 'Պահպանված է', 'შენახულია')
                    : L('Enregistrer la note', 'Сохранить заметку', 'Պահպանել նշումը', 'შენიშვნის შენახვა')}
                </span>
              </button>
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
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) e.stopPropagation();
            }}
            onClick={(e) => e.stopPropagation()}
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

  const filterButtons: ReadonlyArray<{
    id: RepriseStatusFilterGroup;
    label: string;
    count: number;
  }> = [
    {
      id: 'all',
      label: L('Toutes', 'Все', 'Բոլորը', 'ყველა'),
      count: filterCounts.all,
    },
    {
      id: 'waiting',
      label: L('À appeler', 'Ждут звонка', 'Սպասում են զանգի', 'ელოდებიან ზარს'),
      count: filterCounts.waiting,
    },
    {
      id: 'in_progress',
      label: L('En cours', 'В работе', 'Ընթացքի մեջ', 'მუშავდება'),
      count: filterCounts.in_progress,
    },
    {
      id: 'closed',
      label: L('Clôturées', 'Закрытые', 'Փակված', 'დახურული'),
      count: filterCounts.closed,
    },
  ];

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

      {/* Status Filter Strip */}
      {repriseRequests.length > 0 && (
        <div
          data-testid="reprise-status-filters"
          className="flex flex-wrap items-center gap-1.5"
        >
          {filterButtons.map((btn) => {
            const isSelected = statusFilter === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                aria-pressed={isSelected}
                data-testid={`reprise-filter-${btn.id}`}
                onClick={() => setStatusFilter(btn.id)}
                className={`h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-xs'
                    : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <span>{btn.label}</span>
                <span
                  className={`px-1.5 py-0.2 rounded text-[11px] tabular-nums ${
                    isSelected
                      ? 'bg-[var(--primary-foreground)]/20 text-[var(--primary-foreground)]'
                      : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)]'
                  }`}
                >
                  {btn.count}
                </span>
              </button>
            );
          })}
        </div>
      )}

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
      ) : filteredRequests.length === 0 ? (
        <div
          data-testid="reprise-filter-empty"
          className="p-5 rounded-xl bg-[var(--background)] border border-dashed border-[var(--border)] text-center space-y-2.5"
        >
          <p className="text-xs sm:text-sm font-semibold text-[var(--foreground)]">
            {L(
              'Aucune demande dans ce filtre',
              'В этой категории заявок нет',
              'Այս զտիչում հայտեր չկան',
              'ამ ფილტრში მოთხოვნები არ არის'
            )}
          </p>
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className="h-8 px-3 rounded-lg bg-[var(--card)] border border-[var(--border)] hover:border-[var(--primary)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
          >
            {L('Afficher toutes les demandes', 'Показать все заявки', 'Ցուցադրել բոլորը', 'ყველას ჩვენება')}
          </button>
        </div>
      ) : (
        <div
          data-testid="reprise-requests-list"
          className="rounded-xl border border-[var(--border)] bg-[var(--background)] divide-y divide-[var(--border)] overflow-hidden"
        >
          {filteredRequests.map((req) => {
            const isPendingAttention = req.status === 'new' || req.status === 'waiting_call';
            const createdLabel = formatShortDate(req.createdAt);
            const hasOfferedPrice = typeof req.offeredPrice === 'number';

            return (
              <button
                key={req.id}
                type="button"
                data-testid={`reprise-request-row-${req.id}`}
                onClick={() => handleOpenRequest(req)}
                className="w-full text-left px-3.5 sm:px-4 py-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2.5 hover:bg-[var(--surface-muted)]/70 transition cursor-pointer"
              >
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <span
                    className={`text-sm truncate ${
                      isPendingAttention
                        ? 'font-bold text-[var(--foreground)]'
                        : 'font-medium text-[var(--foreground)]'
                    }`}
                  >
                    {req.brand} {req.model} ({req.year})
                  </span>
                  {(req.licensePlate || '').trim() && (
                    <span className="inline-flex px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[11px] font-mono font-semibold text-[var(--foreground)] shrink-0">
                      {(req.licensePlate || '').trim()}
                    </span>
                  )}
                  <span
                    data-testid={`reprise-row-status-${req.id}`}
                    className={`px-2 py-0.5 rounded-md border text-[11px] font-bold shrink-0 ${getStatusBadgeClass(
                      req.status
                    )}`}
                  >
                    {getStatusLabel(req.status)}
                  </span>
                </div>

                <div className="flex items-center gap-3 sm:gap-4 shrink-0 text-xs tabular-nums ml-auto">
                  <span className="text-[var(--muted-foreground)] whitespace-nowrap">
                    {req.mileage.toLocaleString(intlLocale)} km
                  </span>
                  {hasOfferedPrice && (
                    <span
                      data-testid={`reprise-row-price-${req.id}`}
                      className="font-bold text-[var(--ag-profit-color)] whitespace-nowrap"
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
