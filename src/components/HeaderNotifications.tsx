import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Award,
  Bell,
  BellRing,
  CarFront,
  CheckCheck,
  ExternalLink,
  Mail,
  MessageSquare,
  Phone,
  Receipt,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { getIntlLocale, pickLocalized } from '../utils/i18nUtils';
import {
  BillingDocument,
  GarageDocument,
  PublicInquiryRecord,
  ReminderRecord,
  TeamActionNotification,
  Vehicle,
  WarrantyRecord,
} from '../types/garage';
import {
  buildWorkspaceNotifications,
  countUnreadNotifications,
  WorkspaceNotificationItem,
} from '../utils/headerUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { computeFloatingMenuCoords } from '../utils/overlayLockUtils';

interface HeaderNotificationsProps {
  vehicles: Vehicle[];
  reminders?: ReminderRecord[];
  warranties?: WarrantyRecord[];
  billingDocuments?: BillingDocument[];
  documents?: GarageDocument[];
  teamNotifications?: TeamActionNotification[];
  publicInquiries?: PublicInquiryRecord[];
  isEmployee?: boolean;
  onMarkTeamNotificationsRead?: (ids: string[]) => Promise<void> | void;
  onMarkPublicInquiriesRead?: (ids: string[]) => Promise<void> | void;
  onDeletePublicInquiry?: (id: string) => Promise<void> | void;
  onOpenPublicListingUrl?: (url: string) => void;
  onSelectVehicleId?: (vehicleId: string) => void;
  onOpenReminders?: (reminderDate?: string) => void;
  onOpenWarranty?: () => void;
  onOpenBilling?: () => void;
}

const READ_STORAGE_KEY = 'autogarage_notifications_read_ids';

export const HeaderNotifications: React.FC<HeaderNotificationsProps> = ({
  vehicles,
  reminders = [],
  warranties = [],
  billingDocuments = [],
  documents = [],
  teamNotifications = [],
  publicInquiries = [],
  isEmployee = false,
  onMarkTeamNotificationsRead,
  onMarkPublicInquiriesRead,
  onDeletePublicInquiry,
  onOpenPublicListingUrl,
  onSelectVehicleId,
  onOpenReminders,
  onOpenWarranty,
  onOpenBilling,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const intlLocale = getIntlLocale(lang);

  const [isOpen, setIsOpen] = useState(false);
  const [selectedInquiry, setSelectedInquiry] = useState<PublicInquiryRecord | null>(null);
  const [readIds, setReadIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(READ_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((x) => typeof x === 'string');
      }
    } catch {
      // ignore
    }
    return [];
  });

  const [menuCoords, setMenuCoords] = useState<{ top: number; left: number }>({ top: 64, left: 12 });
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useBodyScrollLock(isOpen || Boolean(selectedInquiry));

  const updateMenuCoords = useCallback(() => {
    const el = triggerRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const isMobileViewport = window.innerWidth < 768;
    if (isMobileViewport) {
      setMenuCoords({ top: 64, left: 12 });
      return;
    }
    const menuWidth = menuRef.current?.offsetWidth || 384;
    const menuHeight = menuRef.current?.offsetHeight || 360;
    const next = computeFloatingMenuCoords({
      triggerRect: rect,
      viewportWidth: window.innerWidth,
      viewportHeight: window.innerHeight,
      menuWidth,
      menuHeight,
      align: 'right',
      offset: 8,
      margin: 12,
    });
    setMenuCoords({ top: next.top, left: next.left });
  }, []);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updateMenuCoords();
  }, [isOpen, updateMenuCoords]);

  useEffect(() => {
    if (!isOpen && !selectedInquiry) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (selectedInquiry) {
          setSelectedInquiry(null);
        } else {
          setIsOpen(false);
        }
      }
    };
    window.addEventListener('resize', updateMenuCoords);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('resize', updateMenuCoords);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, selectedInquiry, updateMenuCoords]);

  const notifications = useMemo(
    () =>
      buildWorkspaceNotifications({
        vehicles,
        reminders,
        warranties,
        billingDocuments,
        documents,
        teamNotifications: isEmployee ? [] : teamNotifications,
        publicInquiries: isEmployee ? [] : publicInquiries,
        isEmployee,
        lang,
      }),
    [
      vehicles,
      reminders,
      warranties,
      billingDocuments,
      documents,
      teamNotifications,
      publicInquiries,
      isEmployee,
      lang,
    ]
  );

  const readSet = useMemo(() => new Set(readIds), [readIds]);
  const unreadCount = useMemo(
    () => countUnreadNotifications(notifications, readSet),
    [notifications, readSet]
  );

  const persistReadIds = (nextIds: string[]) => {
    const trimmed = Array.from(new Set(nextIds)).slice(-150);
    setReadIds(trimmed);
    try {
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = () => {
    persistReadIds([...readIds, ...notifications.map((n) => n.id)]);
    const teamIdsToMark = notifications
      .filter((n) => n.teamNotificationId && !n.isReadFromCloud)
      .map((n) => n.teamNotificationId!);
    if (teamIdsToMark.length > 0) {
      void onMarkTeamNotificationsRead?.(teamIdsToMark);
    }
    const inquiryIdsToMark = notifications
      .filter((n) => n.publicInquiryId && !n.isReadFromCloud)
      .map((n) => n.publicInquiryId!);
    if (inquiryIdsToMark.length > 0) {
      void onMarkPublicInquiriesRead?.(inquiryIdsToMark);
    }
  };

  const handleItemClick = (item: WorkspaceNotificationItem) => {
    if (!readSet.has(item.id)) {
      persistReadIds([...readIds, item.id]);
    }
    if (item.teamNotificationId && !item.isReadFromCloud) {
      void onMarkTeamNotificationsRead?.([item.teamNotificationId]);
    }
    if (item.publicInquiryId && !item.isReadFromCloud) {
      void onMarkPublicInquiriesRead?.([item.publicInquiryId]);
    }
    setIsOpen(false);

    if (item.kind === 'public_inquiry') {
      if (item.inquiryRecord) {
        setSelectedInquiry(item.inquiryRecord);
      }
      return;
    }

    if (item.kind === 'team_employee_action') {
      if (item.billingDocId && onOpenBilling) {
        onOpenBilling();
        return;
      }
      if (item.warrantyId && onOpenWarranty) {
        onOpenWarranty();
        return;
      }
      if (item.vehicleId && onSelectVehicleId) {
        onSelectVehicleId(item.vehicleId);
        return;
      }
      return;
    }
    if (item.kind === 'reminder_due') {
      onOpenReminders?.(item.reminderDate);
      return;
    }
    if (item.kind === 'warranty_expiring') {
      onOpenWarranty?.();
      return;
    }
    if (item.kind === 'unpaid_facture') {
      onOpenBilling?.();
      return;
    }
    if (item.vehicleId && onSelectVehicleId) {
      onSelectVehicleId(item.vehicleId);
    }
  };

  const renderKindIcon = (kind: WorkspaceNotificationItem['kind']) => {
    if (kind === 'public_inquiry') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[var(--success)]/15 text-[var(--success)] flex items-center justify-center shrink-0 border border-[var(--success)]/30">
          <MessageSquare className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (kind === 'team_employee_action') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] flex items-center justify-center shrink-0 border border-[var(--ag-info-color)]/30">
          <UserCheck className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (kind === 'reminder_due') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[var(--warning)]/15 text-[var(--warning)] flex items-center justify-center shrink-0 border border-[var(--warning)]/25">
          <BellRing className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (kind === 'ct_expiring') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)] flex items-center justify-center shrink-0 border border-[var(--ag-expense-color)]/25">
          <AlertTriangle className="w-3.5 h-3.5" />
        </span>
      );
    }
    if (kind === 'warranty_expiring') {
      return (
        <span className="w-7 h-7 rounded-lg bg-[var(--primary)]/15 text-[var(--primary)] flex items-center justify-center shrink-0 border border-[var(--primary)]/25">
          <Award className="w-3.5 h-3.5" />
        </span>
      );
    }
    return (
      <span className="w-7 h-7 rounded-lg bg-[var(--warning)]/15 text-[var(--warning)] flex items-center justify-center shrink-0 border border-[var(--warning)]/25">
        <Receipt className="w-3.5 h-3.5" />
      </span>
    );
  };

  const titleLabel = L('Notifications', 'Уведомления', 'Ծանուցումներ', 'შეტყობინებები');

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        data-testid="header-notifications-btn"
        aria-label={titleLabel}
        title={titleLabel}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative inline-flex items-center justify-center h-9 w-9 rounded-[var(--ag-button-radius)] bg-[var(--surface-muted)]/70 hover:bg-[var(--surface-muted)] border border-[var(--border)] text-[var(--foreground)] transition cursor-pointer"
      >
        <Bell className="w-4 h-4 text-[var(--secondary-foreground)]" />
        {unreadCount > 0 && (
          <span
            data-testid="header-notifications-badge"
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[var(--primary)] text-[var(--primary-foreground)] text-[10px] font-extrabold leading-none flex items-center justify-center shadow-sm tabular-nums"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <>
            <div
              data-testid="header-notifications-backdrop"
              aria-hidden="true"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsOpen(false);
              }}
              className="fixed inset-0 z-[9990] bg-transparent"
            />
            <div
              ref={menuRef}
              role="dialog"
              aria-label={titleLabel}
              data-testid="header-notifications-menu"
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              style={
                typeof window !== 'undefined' && window.innerWidth >= 768
                  ? { position: 'fixed', top: menuCoords.top, left: menuCoords.left }
                  : undefined
              }
              className="fixed inset-x-3 top-16 md:inset-x-auto md:w-96 max-w-[calc(100vw-1.5rem)] rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-2xl overflow-hidden z-[9991]"
            >
          <div className="px-3.5 py-2.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-bold text-[var(--foreground)] truncate">
                {titleLabel}
              </span>
              {unreadCount > 0 && (
                <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-[var(--primary)]/15 text-[var(--primary)] tabular-nums">
                  {unreadCount}
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                data-testid="header-notifications-mark-read"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--primary)] hover:underline cursor-pointer shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>
                  {L('Tout lire', 'Прочитать все', 'Կարդալ բոլորը', 'ყველას წაკითხვა')}
                </span>
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div
              data-testid="header-notifications-empty"
              className="px-4 py-6 text-center space-y-1.5"
            >
              <Bell className="w-5 h-5 text-[var(--muted-foreground)] mx-auto opacity-60" />
              <p className="text-xs font-semibold text-[var(--foreground)]">
                {L(
                  'Aucune notification',
                  'Нет новых уведомлений',
                  'Նոր ծանուցումներ չկան',
                  'ახალი შეტყობინებები არ არის'
                )}
              </p>
              <p className="text-[11px] text-[var(--muted-foreground)]">
                {L(
                  'Rappels, CT, garanties et factures sont à jour.',
                  'Все напоминания, CT, гарантии и счета в порядке.',
                  'Բոլոր հիշեցումները, CT-ն, երաշխիքները և հաշիվները կարգին են։',
                  'ყველა შეხსენება, CT, გარანტია და ინვოისი წესრიგშია.'
                )}
              </p>
            </div>
          ) : (
            <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border)]/60 p-1.5">
              {notifications.map((item) => {
                const isUnread = !item.isReadFromCloud && !readSet.has(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`header-notification-item-${item.id}`}
                    onClick={() => handleItemClick(item)}
                    className={`w-full flex items-start gap-2.5 p-2 rounded-xl text-left transition cursor-pointer ${
                      isUnread
                        ? 'bg-[var(--surface-muted)]/45 hover:bg-[var(--surface-muted)]'
                        : 'hover:bg-[var(--surface-muted)]/60 opacity-75'
                    }`}
                  >
                    {renderKindIcon(item.kind)}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {item.badgeLabel && (
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider shrink-0 border ${
                                item.kind === 'public_inquiry'
                                  ? 'bg-[var(--success)]/15 text-[var(--success)] border-[var(--success)]/30'
                                  : 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/30'
                              }`}
                            >
                              {item.badgeLabel}
                            </span>
                          )}
                          <p className="text-xs font-bold text-[var(--foreground)] truncate">
                            {item.title}
                          </p>
                        </div>
                        {isUnread && (
                          <span
                            aria-hidden="true"
                            className="w-2 h-2 rounded-full bg-[var(--primary)] shrink-0"
                          />
                        )}
                      </div>
                      <p className="text-[11px] text-[var(--muted-foreground)] leading-snug mt-0.5 line-clamp-2">
                        {item.description}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
            </div>
          </>,
          document.body
        )}

      {selectedInquiry && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="public-inquiry-detail-modal"
          className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl bg-[var(--card)] border border-[var(--border)] shadow-2xl overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-xl bg-[var(--success)]/15 text-[var(--success)] border border-[var(--success)]/30 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-[var(--foreground)] truncate">
                    {selectedInquiry.firstName} {selectedInquiry.lastName}
                  </h3>
                  <p className="text-[11px] text-[var(--muted-foreground)] truncate">
                    {selectedInquiry.createdAt
                      ? new Date(selectedInquiry.createdAt).toLocaleString(intlLocale, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
                onClick={() => setSelectedInquiry(null)}
                className="w-8 h-8 rounded-lg hover:bg-[var(--surface-muted)] flex items-center justify-center text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Vehicle inquired about */}
              <div
                data-testid="public-inquiry-modal-vehicle"
                className="flex items-center gap-3 p-3 rounded-xl bg-[var(--background)] border border-[var(--border)]"
              >
                <div className="w-16 h-12 rounded-lg overflow-hidden bg-[var(--surface-muted)] shrink-0">
                  {selectedInquiry.vehiclePhoto ? (
                    <img
                      src={selectedInquiry.vehiclePhoto}
                      alt={selectedInquiry.vehicleTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[var(--muted-foreground)]">
                      <CarFront className="w-5 h-5" />
                    </div>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-[var(--foreground)] truncate">
                    {selectedInquiry.vehicleTitle || `${selectedInquiry.brand} ${selectedInquiry.model}`}
                  </p>
                  <p className="text-[11px] text-[var(--muted-foreground)] tabular-nums mt-0.5">
                    {selectedInquiry.year} · {selectedInquiry.mileage.toLocaleString(intlLocale)} km
                    {selectedInquiry.sellingPrice > 0
                      ? ` · ${selectedInquiry.sellingPrice.toLocaleString(intlLocale)} €`
                      : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {selectedInquiry.vehicleUrl && onOpenPublicListingUrl && (
                    <button
                      type="button"
                      data-testid="public-inquiry-open-listing-btn"
                      onClick={() => {
                        const url = selectedInquiry.vehicleUrl;
                        setSelectedInquiry(null);
                        onOpenPublicListingUrl(url);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-[var(--surface-muted)] hover:bg-[var(--border)] text-[11px] font-semibold text-[var(--foreground)] inline-flex items-center gap-1 transition cursor-pointer"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>{L('Annonce', 'Объявление', 'Հայտարարություն', 'განცხადება')}</span>
                    </button>
                  )}
                  {selectedInquiry.vehicleId && onSelectVehicleId && (
                    <button
                      type="button"
                      data-testid="public-inquiry-open-vehicle-btn"
                      onClick={() => {
                        const vId = selectedInquiry.vehicleId!;
                        setSelectedInquiry(null);
                        onSelectVehicleId(vId);
                      }}
                      className="h-8 px-2.5 rounded-lg bg-[var(--primary)]/15 hover:bg-[var(--primary)]/25 text-[11px] font-semibold text-[var(--primary)] transition cursor-pointer"
                    >
                      {L('Dossier', 'Карточка', 'Քարտ', 'ბარათი')}
                    </button>
                  )}
                </div>
              </div>

              {/* Client contact channels */}
              <div className="flex flex-wrap gap-2">
                <a
                  href={`tel:${selectedInquiry.phone.replace(/\s+/g, '')}`}
                  data-testid="public-inquiry-modal-phone"
                  className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold transition"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span>{selectedInquiry.phone}</span>
                </a>
                {selectedInquiry.email && (
                  <a
                    href={`mailto:${selectedInquiry.email}`}
                    data-testid="public-inquiry-modal-email"
                    className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)] hover:bg-[var(--surface-muted)] text-[var(--foreground)] text-xs font-semibold transition"
                  >
                    <Mail className="w-3.5 h-3.5 text-[var(--muted-foreground)]" />
                    <span>{selectedInquiry.email}</span>
                  </a>
                )}
              </div>

              {/* Client Message */}
              <div className="p-3.5 rounded-xl bg-[var(--background)] border border-[var(--border)]">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)] mb-1">
                  {L('Message du client', 'Сообщение покупателя', 'Հաճախորդի հաղորդագրությունը', 'მყიდველის შეტყობინება')}
                </p>
                <p
                  data-testid="public-inquiry-modal-message"
                  className="text-xs sm:text-sm text-[var(--foreground)] whitespace-pre-line leading-relaxed"
                >
                  {selectedInquiry.message}
                </p>
              </div>
            </div>

            <div className="px-5 py-3 border-t border-[var(--border)] bg-[var(--background)]/50 flex items-center justify-between gap-2">
              {onDeletePublicInquiry ? (
                <button
                  type="button"
                  data-testid="public-inquiry-delete-btn"
                  onClick={() => {
                    const id = selectedInquiry.id;
                    setSelectedInquiry(null);
                    void onDeletePublicInquiry(id);
                  }}
                  className="h-9 px-3 rounded-xl text-xs font-semibold text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 inline-flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{L('Supprimer', 'Удалить', 'Հեռացնել', 'წაშლა')}</span>
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setSelectedInquiry(null)}
                className="h-9 px-4 rounded-xl bg-[var(--surface-muted)] hover:bg-[var(--border)] text-xs font-bold text-[var(--foreground)] transition cursor-pointer"
              >
                {L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
