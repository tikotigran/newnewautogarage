import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRightLeft,
  BarChart3,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  FileText,
  Layers,
  Plus,
  Printer,
  Receipt,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  ActiveTeamSession,
  BillingCatalogItem,
  BillingDocument,
  BillingDocumentStatus,
  BillingDocumentType,
  BillingLaborRates,
  Client,
  GarageSettings,
  GarageWorkspace,
  Vehicle,
} from '../types/garage';
import { auth } from '../services/firebase';
import { isEmployeeSession } from '../utils/teamAccess';
import { emitTeamActionNotification, recordEmployeePendingOp } from '../services/teamService';
import {
  computeBillingLedgerKpis,
  filterBillingDocuments,
  getBillingStatusBadgeClass,
  getBillingStatusLabel,
  getBillingTypeBadgeClass,
  getBillingTypeShortLabel,
  getMonthNames,
  resolveBillingLaborRates,
} from '../utils/billing';
import {
  convertBillingDocumentToFacture,
  deleteBillingDocument,
  seedDemoBillingData,
} from '../services/billingService';
import {
  CreateClientInput,
  fetchGarageSettingsFromCloud,
  getGarageSettings,
} from '../services/garageService';
import { buildBillingDocumentPdfBlob } from '../utils/billingPdf';
import { buildBillingPrintHtml } from '../utils/billingPrintHtml';
import { formatEuro } from '../utils/finance';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { useI18n } from '../i18n/I18nContext';
import { pickLocalized } from '../utils/i18nUtils';
import { ThemedSelect } from './ThemedSelect';
import { SensitiveAmount } from './SensitiveAmount';
import { DocumentEditorPage } from './DocumentEditorPage';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { BillingStatsPage } from './BillingStatsPage';
import { CatalogPage } from './CatalogPage';
import { BillingPrintSheet } from './BillingPrintSheet';

interface BillingViewProps {
  documents: BillingDocument[];
  catalogItems: BillingCatalogItem[];
  vehicles: Vehicle[];
  clients: Client[];
  garageSettings: GarageSettings;
  garages?: GarageWorkspace[];
  userId: string;
  userEmail?: string | null;
  activeGarageId: string | null;
  hideSensitivePrices?: boolean;
  activeTeamSession?: ActiveTeamSession | null;
  canViewOwnerFinances?: boolean;
  onAddClient: (input: CreateClientInput) => Promise<Client>;
  onSaveSettings: (nextSettings: GarageSettings) => Promise<void>;
  onToast?: (msg: string) => void;
}

type BillingSubView = 'ledger' | 'editor' | 'stats' | 'catalog';

const ALL_STATUSES: BillingDocumentStatus[] = [
  'draft',
  'sent',
  'accepted',
  'refused',
  'converted',
  'signed',
  'issued',
  'pending',
  'paid',
];

const STATUS_DOT_COLORS: Record<BillingDocumentStatus, string> = {
  draft: 'bg-[var(--muted-foreground)]',
  sent: 'bg-[var(--ag-info-color)]',
  accepted: 'bg-[var(--success)]',
  refused: 'bg-[var(--ag-expense-color)]',
  converted: 'bg-[var(--primary)]',
  signed: 'bg-[var(--success)]',
  issued: 'bg-[var(--ag-info-color)]',
  pending: 'bg-[var(--warning)]',
  paid: 'bg-[var(--success)]',
};

export const BillingView: React.FC<BillingViewProps> = ({
  documents,
  catalogItems,
  vehicles,
  clients,
  garageSettings,
  garages = [],
  userId,
  userEmail,
  activeGarageId,
  hideSensitivePrices = false,
  activeTeamSession = null,
  canViewOwnerFinances = true,
  onAddClient,
  onSaveSettings,
  onToast,
}) => {
  const { lang } = useI18n();
  const L = <T,>(fr: T, ru: T, hy: T, ka: T) => pickLocalized(lang, { fr, ru, hy, ka });
  const isEmployee = isEmployeeSession(activeTeamSession);
  const canSeeOwnerFinances = !isEmployee || Boolean(canViewOwnerFinances);

  const now = useMemo(() => new Date(), []);
  const [subView, setSubView] = useState<BillingSubView>('ledger');
  const [editorMode, setEditorMode] = useState<'create' | 'edit'>('create');
  const [editorType, setEditorType] = useState<BillingDocumentType>('devis');
  const [editingDoc, setEditingDoc] = useState<BillingDocument | null>(null);

  // Per-garage settings cache so any invoice emitter garage renders real data without switching global activeGarageId
  const buildLocalSettingsMap = useCallback((): Record<string, GarageSettings> => {
    const map: Record<string, GarageSettings> = {};
    const ids = new Set<string>();
    if (garageSettings?.garageId) ids.add(garageSettings.garageId);
    if (activeGarageId) ids.add(activeGarageId);
    for (const g of garages) {
      if (g?.id) ids.add(g.id);
    }
    for (const doc of documents) {
      if (doc?.garageId) ids.add(doc.garageId);
      if (doc?.emitterGarageId) ids.add(doc.emitterGarageId);
    }
    ids.forEach((id) => {
      map[id] = getGarageSettings(id);
    });
    if (garageSettings?.garageId) {
      map[garageSettings.garageId] = garageSettings;
    }
    return map;
  }, [activeGarageId, documents, garageSettings, garages]);

  const [settingsByGarageId, setSettingsByGarageId] = useState<Record<string, GarageSettings>>(
    () => buildLocalSettingsMap()
  );
  const fetchedCloudGaragesRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setSettingsByGarageId((prev) => ({
      ...prev,
      ...buildLocalSettingsMap(),
    }));
  }, [buildLocalSettingsMap]);

  useEffect(() => {
    const onSettingsUpdated = () => {
      setSettingsByGarageId((prev) => ({
        ...prev,
        ...buildLocalSettingsMap(),
      }));
    };
    window.addEventListener('autogarage_settings_updated', onSettingsUpdated);
    return () => window.removeEventListener('autogarage_settings_updated', onSettingsUpdated);
  }, [buildLocalSettingsMap]);

  useEffect(() => {
    fetchedCloudGaragesRef.current.clear();
  }, [userId]);

  const ensureGarageSettingsLoaded = useCallback(
    async (garageId: string) => {
      const cleanId = garageId?.trim();
      if (!cleanId) return;
      const local = getGarageSettings(cleanId);
      setSettingsByGarageId((prev) => ({ ...prev, [cleanId]: local }));

      if (!auth.currentUser || !userId || fetchedCloudGaragesRef.current.has(cleanId)) {
        return;
      }
      fetchedCloudGaragesRef.current.add(cleanId);
      try {
        const cloud = await fetchGarageSettingsFromCloud(userId, cleanId);
        setSettingsByGarageId((prev) => ({ ...prev, [cleanId]: cloud }));
      } catch {
        fetchedCloudGaragesRef.current.delete(cleanId);
      }
    },
    [userId]
  );

  useEffect(() => {
    if (!auth.currentUser || !userId) return;
    const ids = new Set<string>();
    for (const g of garages) {
      if (g?.id) ids.add(g.id);
    }
    for (const doc of documents) {
      if (doc?.emitterGarageId) ids.add(doc.emitterGarageId);
      if (doc?.garageId) ids.add(doc.garageId);
    }
    ids.forEach((id) => {
      void ensureGarageSettingsLoaded(id);
    });
  }, [documents, ensureGarageSettingsLoaded, garages, userId]);

  // Period controls
  const [selectedYear, setSelectedYear] = useState<number | 'all'>(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState<number | 'all'>(now.getMonth() + 1);

  // Search & filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | BillingDocumentType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | BillingDocumentStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [isSeedingDemo, setIsSeedingDemo] = useState(false);

  // Document HTML/Print/PDF Preview Modal (no blocked blob iframe)
  const [previewDoc, setPreviewDoc] = useState<BillingDocument | null>(null);

  useBodyScrollLock(Boolean(previewDoc));
  const [printFallbackNotice, setPrintFallbackNotice] = useState<{
    kind: 'opened' | 'blocked';
    message: string;
    htmlUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!canSeeOwnerFinances && subView === 'stats') {
      setSubView('ledger');
    }
  }, [canSeeOwnerFinances, subView]);

  useEffect(() => {
    return () => {
      if (printFallbackNotice?.htmlUrl) {
        URL.revokeObjectURL(printFallbackNotice.htmlUrl);
      }
    };
  }, [printFallbackNotice]);

  const monthNames = useMemo(() => getMonthNames(lang), [lang]);
  const rates = useMemo(() => resolveBillingLaborRates(garageSettings), [garageSettings]);

  const availableYears = useMemo(() => {
    const years = new Set<number>([now.getFullYear()]);
    for (const d of documents) {
      const m = /^(\d{4})/.exec(d.issueDate || '');
      if (m) years.add(Number(m[1]));
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [documents, now]);

  const filteredDocs = useMemo(
    () =>
      filterBillingDocuments(documents, {
        year: selectedYear,
        month: selectedMonth,
        typeFilter,
        statusFilter,
        searchQuery,
      }),
    [documents, selectedYear, selectedMonth, typeFilter, statusFilter, searchQuery]
  );

  // Period-scoped documents (ignoring type/status filters) for KPI totals if desired, or filteredDocs:
  // Matching standard ledger: KPIs reflect currently scoped period & search/filters
  const kpis = useMemo(() => computeBillingLedgerKpis(filteredDocs), [filteredDocs]);

  const handleOpenCreate = (type: BillingDocumentType) => {
    setEditorMode('create');
    setEditorType(type);
    setEditingDoc(null);
    setSubView('editor');
  };

  const handleOpenEdit = (doc: BillingDocument) => {
    setEditorMode('edit');
    setEditorType(doc.type);
    setEditingDoc(doc);
    setSubView('editor');
  };

  const handlePreviewPdf = (doc: BillingDocument) => {
    setPrintFallbackNotice(null);
    const targetId = doc.emitterGarageId || doc.garageId;
    if (targetId) {
      void ensureGarageSettingsLoaded(targetId);
    }
    setPreviewDoc(doc);
  };

  const handleClosePdfPreview = () => {
    setPrintFallbackNotice(null);
    setPreviewDoc(null);
  };

  const handleDownloadPreviewPdf = () => {
    if (!previewDoc) return;
    const { blob, fileName } = buildBillingDocumentPdfBlob(previewDoc, garageSettings, {
      garages,
      settingsByGarageId,
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handlePrintPreview = () => {
    if (!previewDoc) return;
    setPrintFallbackNotice(null);

    let beforePrintTriggered = false;
    const onBeforePrint = () => {
      beforePrintTriggered = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    let insideIframe = false;
    try {
      insideIframe = window.self !== window.top;
    } catch {
      insideIframe = true;
    }

    const t0 = Date.now();
    try {
      window.print();
    } catch {
      beforePrintTriggered = false;
    }
    window.removeEventListener('beforeprint', onBeforePrint);
    const elapsedMs = Date.now() - t0;

    // Inside sandboxed iframes (e.g. AI Studio preview), window.print() can be silently blocked
    // without firing beforeprint or blocking the thread. Fall back to a clean standalone _blank tab.
    if (!beforePrintTriggered || (insideIframe && elapsedMs < 35)) {
      const printableHtml = buildBillingPrintHtml(previewDoc, garageSettings, {
        autoPrint: true,
        garages,
        settingsByGarageId,
      });
      const htmlBlob = new Blob([printableHtml], { type: 'text/html;charset=utf-8' });
      const htmlUrl = URL.createObjectURL(htmlBlob);

      let openedTab = false;
      try {
        const printWin = window.open('', '_blank');
        if (printWin && !printWin.closed) {
          printWin.document.open();
          printWin.document.write(printableHtml);
          printWin.document.close();
          openedTab = true;
        }
      } catch {
        openedTab = false;
      }

      if (openedTab) {
        setPrintFallbackNotice({
          kind: 'opened',
          htmlUrl,
          message: L(
            'L’impression directe depuis l’aperçu est bloquée par le cadre du navigateur : la fiche prête à imprimer a été ouverte dans un nouvel onglet.',
            'Прямая печать из окна предпросмотра заблокирована браузером / iframe: бланк открыт в новой вкладке с автопечатью.',
            'Ուղղակի տպումը արգելափակվել է դիտարկիչի կողմից․ բլանկը բացվել է նոր ներդիրում։',
            'პირდაპირი ბეჭდვა დაბლოკა ბრაუզერმა / iframe-მა: ბლანკი გაიხსნა ახალ ჩანართში ავტობეჭდვით.'
          ),
        });
      } else {
        setPrintFallbackNotice({
          kind: 'blocked',
          htmlUrl,
          message: L(
            'Le navigateur a bloqué l’impression directe et l’ouverture automatique de l’onglet. Cliquez sur « Ouvrir la fiche » ou utilisez « Télécharger ».',
            'Браузер заблокировал прямую печать и всплывающее окно. Нажмите «Открыть бланк» или скачайте PDF кнопкой «Télécharger».',
            'Դիտարկիչը արգելափակել է տպումը և նոր ներդիրը։ Սեղմեք «Բացել բլանկը» կամ «Ներբեռնել»։',
            'ბრაუզერმა დაბლოკა ბეჭდვა და ახალი ფანჯარა. დააჭირეთ «ბლანკის გახსნას» ან «ჩამოტვირთვას».'
          ),
        });
      }
    }
  };

  const handleStepPeriod = (delta: -1 | 1) => {
    if (selectedYear === 'all') {
      setSelectedYear(now.getFullYear());
      setSelectedMonth(now.getMonth() + 1);
      return;
    }
    if (selectedMonth === 'all') {
      setSelectedYear(selectedYear + delta);
      return;
    }
    let nextMonth = selectedMonth + delta;
    let nextYear = selectedYear;
    if (nextMonth < 1) {
      nextMonth = 12;
      nextYear -= 1;
    } else if (nextMonth > 12) {
      nextMonth = 1;
      nextYear += 1;
    }
    setSelectedYear(nextYear);
    setSelectedMonth(nextMonth);
  };

  const handleQuickConvert = async (doc: BillingDocument) => {
    if (doc.type === 'facture' || doc.status === 'converted') return;
    setConvertingId(doc.id);
    try {
      const facture = await convertBillingDocumentToFacture(
        doc,
        documents,
        rates.defaultDueDays,
        userEmail
      );
      if (isEmployee && activeTeamSession) {
        if (!auth.currentUser) {
          recordEmployeePendingOp(activeTeamSession.ownerUid, {
            kind: 'billing_upsert',
            id: facture.id,
            payload: facture,
            timestamp: facture.updatedAt,
          });
        }
        void emitTeamActionNotification({
          session: activeTeamSession,
          actionType: 'billing_created',
          garageId: activeGarageId || facture.garageId,
          billingDocId: facture.id,
          docNumber: facture.docNumber,
          amount: facture.totalTtc,
          vehicleLabel: facture.vehicleLabel || [facture.vehicleMake, facture.vehicleModel].filter(Boolean).join(' ') || undefined,
          details: facture.clientName,
        });
      }
      onToast?.(
        L(
          `Facture ${facture.docNumber} créée depuis ${doc.docNumber}`,
          `Создан счёт ${facture.docNumber} из ${doc.docNumber}`,
          `Ստեղծվեց ${facture.docNumber} հաշիվ`,
          `შეიქმნა ინვოისი ${facture.docNumber}`
        )
      );
      setEditorMode('edit');
      setEditorType('facture');
      setEditingDoc(facture);
      setSubView('editor');
    } finally {
      setConvertingId(null);
    }
  };

  const handleDeleteDoc = async (docId: string) => {
    await deleteBillingDocument(docId);
    setConfirmDeleteId(null);
    onToast?.(L('Document supprimé', 'Документ удалён', 'Փաստաթուղթը ջնջված է', 'დოკუმენტი წაშლილია'));
  };

  const handleSeedDemo = async () => {
    setIsSeedingDemo(true);
    try {
      await seedDemoBillingData(
        userId,
        activeGarageId || undefined,
        vehicles,
        clients
      );
      onToast?.(
        L(
          'Données de démonstration facturation chargées',
          'Демо-данные счетов и каталога загружены',
          'Դեմո տվյալները բեռնվեցին',
          'დემო მონაცემები ჩატვირთულია'
        )
      );
    } finally {
      setIsSeedingDemo(false);
    }
  };

  const handleSaveLaborRates = async (nextRates: BillingLaborRates) => {
    await onSaveSettings({
      ...garageSettings,
      billingRates: nextRates,
    });
  };

  const formatShortDate = (dateStr?: string): string => {
    if (!dateStr) return '—';
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr.trim());
    if (!match) return dateStr;
    return `${match[3]}/${match[2]}/${match[1]}`;
  };

  const periodSubtitle =
    selectedYear === 'all'
      ? L('Tout l’historique', 'За всё время', 'Ամբողջ ժամանակաշրջանը', 'მთელი პერიოდი')
      : selectedMonth === 'all'
      ? `${L('Année', 'Год', 'Տարի', 'წელი')} ${selectedYear}`
      : `${monthNames[selectedMonth - 1]} ${selectedYear}`;

  return (
    <div data-testid="billing-view-root">
      {subView === 'editor' && (
        <DocumentEditorPage
          mode={editorMode}
          docType={editorType}
          initialDoc={editingDoc}
          existingDocs={documents}
          catalogItems={catalogItems}
          vehicles={vehicles}
          clients={clients}
          garageSettings={garageSettings}
          garages={garages}
          settingsByGarageId={settingsByGarageId}
          onEnsureGarageSettings={ensureGarageSettingsLoaded}
          userId={userId}
          userEmail={userEmail}
          activeGarageId={activeGarageId}
          hideSensitivePrices={hideSensitivePrices}
          onAddClient={onAddClient}
          onSaveLaborRates={handleSaveLaborRates}
          onSaved={(savedDoc) => {
            setEditingDoc(savedDoc);
            if (isEmployee && activeTeamSession) {
              if (!auth.currentUser) {
                recordEmployeePendingOp(activeTeamSession.ownerUid, {
                  kind: 'billing_upsert',
                  id: savedDoc.id,
                  payload: savedDoc,
                  timestamp: savedDoc.updatedAt,
                });
              }
              if (editorMode === 'create') {
                void emitTeamActionNotification({
                  session: activeTeamSession,
                  actionType: 'billing_created',
                  garageId: activeGarageId || savedDoc.garageId,
                  billingDocId: savedDoc.id,
                  docNumber: savedDoc.docNumber,
                  amount: savedDoc.totalTtc,
                  vehicleLabel: savedDoc.vehicleLabel || [savedDoc.vehicleMake, savedDoc.vehicleModel].filter(Boolean).join(' ') || undefined,
                  details: savedDoc.clientName,
                });
              }
            }
            onToast?.(
              L(
                `${getBillingTypeShortLabel(savedDoc.type, lang)} ${savedDoc.docNumber} enregistré`,
                `Документ ${savedDoc.docNumber} сохранён`,
                `${savedDoc.docNumber} պահպանվեց`,
                `${savedDoc.docNumber} შენახულია`
              )
            );
            setSubView('ledger');
          }}
          onConverted={(facture) => {
            if (isEmployee && activeTeamSession) {
              if (!auth.currentUser) {
                recordEmployeePendingOp(activeTeamSession.ownerUid, {
                  kind: 'billing_upsert',
                  id: facture.id,
                  payload: facture,
                  timestamp: facture.updatedAt,
                });
              }
              void emitTeamActionNotification({
                session: activeTeamSession,
                actionType: 'billing_created',
                garageId: activeGarageId || facture.garageId,
                billingDocId: facture.id,
                docNumber: facture.docNumber,
                amount: facture.totalTtc,
                vehicleLabel: facture.vehicleLabel || [facture.vehicleMake, facture.vehicleModel].filter(Boolean).join(' ') || undefined,
                details: facture.clientName,
              });
            }
            setEditorMode('edit');
            setEditorType('facture');
            setEditingDoc(facture);
          }}
          onOpenCatalog={() => setSubView('catalog')}
          onPreviewPdf={handlePreviewPdf}
          onBack={() => setSubView('ledger')}
          onToast={onToast}
        />
      )}

      {subView === 'stats' && canSeeOwnerFinances && (
        <BillingStatsPage
          documents={documents}
          initialYear={selectedYear === 'all' ? now.getFullYear() : selectedYear}
          initialMonth={selectedMonth === 'all' ? now.getMonth() + 1 : selectedMonth}
          hideSensitivePrices={hideSensitivePrices}
          onBack={() => setSubView('ledger')}
        />
      )}

      {subView === 'catalog' && (
        <CatalogPage
          items={catalogItems}
          userId={userId}
          activeGarageId={activeGarageId}
          hideSensitivePrices={hideSensitivePrices}
          onBack={() => setSubView('ledger')}
          onToast={onToast}
        />
      )}

      {subView === 'ledger' && (
        <div data-testid="billing-ledger-page" className="space-y-5 pb-10">
          {/* Header & Primary Action Buttons */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-2xl font-bold tracking-tight text-[var(--foreground)] flex items-center gap-2">
                  <Receipt className="w-6 h-6 text-[var(--primary)] shrink-0" />
                  <span>
                    {L(
                      'Devis & Facturation',
                      'Сметы и счета',
                      'Նախահաշիվներ և հաշիվներ',
                      'ხარჯთაღრიცხვა და ინვოისები'
                    )}
                  </span>
                </h1>
                <span className="text-xs font-medium text-[var(--muted-foreground)]">
                  / {filteredDocs.length}{' '}
                  {L('document(s)', 'док.', 'փաստաթուղթ', 'დოკ.')} · {periodSubtitle}
                </span>
              </div>
              <p className="text-xs text-[var(--muted-foreground)] mt-1">
                {L(
                  'Devis, factures atelier, ordres de réparation, catalogue pièces/forfaits et statistiques.',
                  'Сметы, счета СТО, заказ-наряды (ODR), каталог запчастей/пакетов и статистика выручки.',
                  'Նախահաշիվներ, հաշիվներ, վերանորոգման պատվերներ և վիճակագրություն։',
                  'ხარჯთაღრიცხვები, ინვოისები, ODR და შემოსავლის სტატისტიკა.'
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {documents.length === 0 && (
                <button
                  type="button"
                  data-testid="billing-seed-demo-btn"
                  onClick={handleSeedDemo}
                  disabled={isSeedingDemo}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>
                    {isSeedingDemo
                      ? '...'
                      : L('Charger démo', 'Загрузить демо', 'Դեմո տվյալներ', 'დემო მონაცემები')}
                  </span>
                </button>
              )}

              <button
                type="button"
                data-testid="billing-new-devis-btn"
                onClick={() => handleOpenCreate('devis')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--ag-button-radius)] border border-[var(--ag-info-color)]/35 bg-[var(--ag-info-color)]/15 hover:bg-[var(--ag-info-color)]/25 text-[var(--ag-info-color)] text-xs font-bold transition cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{L('Devis', 'Смета', 'Devis', 'Devis')}</span>
              </button>

              <button
                type="button"
                data-testid="billing-new-facture-btn"
                onClick={() => handleOpenCreate('facture')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--ag-button-radius)] bg-[var(--primary)] hover:opacity-90 text-[var(--primary-foreground)] text-xs font-bold transition cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{L('Facture', 'Счёт', 'Facture', 'Facture')}</span>
              </button>

              <button
                type="button"
                data-testid="billing-new-odr-btn"
                onClick={() => handleOpenCreate('odr')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--ag-button-radius)] border border-[var(--warning)]/35 bg-[var(--warning)]/15 hover:bg-[var(--warning)]/25 text-[var(--warning)] text-xs font-bold transition cursor-pointer shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ODR</span>
              </button>

              {canSeeOwnerFinances && (
                <button
                  type="button"
                  data-testid="billing-open-stats-btn"
                  onClick={() => setSubView('stats')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
                >
                  <BarChart3 className="w-3.5 h-3.5 text-[var(--primary)]" />
                  <span>{L('Stats', 'Статистика', 'Վիճակագրություն', 'სტატისტიკა')}</span>
                </button>
              )}

              <button
                type="button"
                data-testid="billing-open-catalog-btn"
                onClick={() => setSubView('catalog')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--card)] hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[var(--primary)]" />
                <span>{L('Catalogue', 'Каталог', 'Կատալոգ', 'კატალոგი')}</span>
              </button>
            </div>
          </div>

          {/* Period Navigation Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5">
            <div className="flex items-center gap-1.5 w-full sm:w-auto">
              <button
                type="button"
                data-testid="billing-period-prev"
                onClick={() => handleStepPeriod(-1)}
                aria-label={L('Période précédente', 'Предыдущий период', 'Նախորդ', 'წინა')}
                className="w-8 h-8 shrink-0 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 hover:bg-[var(--surface-muted)] flex items-center justify-center text-[var(--foreground)] transition cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex-1 min-w-[110px] sm:flex-none sm:w-36">
                <ThemedSelect
                  testId="billing-period-month"
                  ariaLabel={L('Mois', 'Месяц', 'Ամիս', 'თვე')}
                  value={String(selectedMonth)}
                  onChange={(val) =>
                    setSelectedMonth(val === 'all' ? 'all' : Number(val))
                  }
                  options={[
                    { value: 'all', label: L('Tous les mois', 'Все месяцы', 'Բոլոր ամիսները', 'ყველა თვე') },
                    ...monthNames.map((mName, idx) => ({
                      value: String(idx + 1),
                      label: mName,
                    })),
                  ]}
                  triggerClassName="w-full h-8 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold text-[var(--foreground)]"
                />
              </div>

              <div className="w-24 sm:w-28 shrink-0">
                <ThemedSelect
                  testId="billing-period-year"
                  ariaLabel={L('Année', 'Год', 'Տարի', 'წელი')}
                  value={String(selectedYear)}
                  onChange={(val) =>
                    setSelectedYear(val === 'all' ? 'all' : Number(val))
                  }
                  options={[
                    { value: 'all', label: L('Toutes', 'Все годы', 'Բոլորը', 'ყველა') },
                    ...availableYears.map((y) => ({
                      value: String(y),
                      label: String(y),
                    })),
                  ]}
                  triggerClassName="w-full h-8 px-2.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold text-[var(--foreground)]"
                />
              </div>

              <button
                type="button"
                data-testid="billing-period-next"
                onClick={() => handleStepPeriod(1)}
                aria-label={L('Période suivante', 'Следующий период', 'Հաջորդ', 'შემდეგი')}
                className="w-8 h-8 shrink-0 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 hover:bg-[var(--surface-muted)] flex items-center justify-center text-[var(--foreground)] transition cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
              {L('CHIFFRES', 'ПОКАЗАТЕЛИ', 'ՑՈՒՑԱՆԻՇՆԵՐ', 'მაჩვენებლები')} — {periodSubtitle}
            </div>
          </div>

          {/* KPI Cards (Hide garage revenue KPI when employee has no owner finance access) */}
          <div className={`grid grid-cols-2 sm:grid-cols-3 ${canSeeOwnerFinances ? 'lg:grid-cols-5' : 'lg:grid-cols-4'} gap-3`}>
            <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                {L('Documents', 'Документов', 'Փաստաթղթեր', 'დოკუმენტები')}
              </div>
              <div
                data-testid="billing-kpi-total"
                className="text-2xl font-extrabold tabular-nums text-[var(--foreground)] mt-1"
              >
                {kpis.totalDocuments}
              </div>
            </div>

            <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                {L('Devis', 'Сметы', 'Նախահաշիվ', 'ხარჯთაღრიცხვა')}
              </div>
              <div
                data-testid="billing-kpi-devis"
                className="text-2xl font-extrabold tabular-nums text-[var(--ag-info-color)] mt-1"
              >
                {kpis.devisCount}
              </div>
            </div>

            <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                {L('Factures', 'Счета', 'Հաշիվներ', 'ინვოისები')}
              </div>
              <div
                data-testid="billing-kpi-factures"
                className="text-2xl font-extrabold tabular-nums text-[var(--ag-profit-color)] mt-1"
              >
                {kpis.facturesCount}
              </div>
            </div>

            <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                ODR
              </div>
              <div
                data-testid="billing-kpi-odr"
                className="text-2xl font-extrabold tabular-nums text-[var(--warning)] mt-1"
              >
                {kpis.odrCount}
              </div>
            </div>

            {canSeeOwnerFinances && (
              <div className="col-span-2 sm:col-span-1 rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-4">
                <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                  {L('CA Net TTC', 'Чистый CA TTC', 'Մաքուր CA TTC', 'წმინდა CA TTC')}
                </div>
                <div
                  data-testid="billing-kpi-ca-net"
                  className="text-2xl font-extrabold tabular-nums text-[var(--primary)] mt-1"
                >
                  <SensitiveAmount hidden={hideSensitivePrices}>
                    <span>{formatEuro(kpis.caNetTtc)}</span>
                  </SensitiveAmount>
                </div>
              </div>
            )}
          </div>

          {/* Search + Type & Status Filters */}
          <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] p-3 flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                data-testid="billing-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={L(
                  'Rechercher dans tout l’historique : client, immat, numéro...',
                  'Поиск по документам: клиент, госномер, № документа...',
                  'Որոնում՝ հաճախորդ, համարանիշ, համար...',
                  'ძებნა: კლიენტი, ნომერი, დოკუმენტი...'
                )}
                {...getNoAutofillProps('billing_ledger_search')}
                className="w-full h-9 pl-9 pr-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
              <div className="w-36">
                <ThemedSelect
                  testId="billing-filter-type"
                  ariaLabel={L('Filtrer par type', 'Фильтр по типу', 'Զտել ըստ տեսակի', 'ტიპის ფილტრი')}
                  value={typeFilter}
                  onChange={(val) => setTypeFilter(val as 'all' | BillingDocumentType)}
                  options={[
                    { value: 'all', label: L('Tous types', 'Все типы', 'Բոլոր տեսակները', 'ყველა ტიპი') },
                    { value: 'devis', label: L('Devis', 'Смета', 'Devis', 'Devis') },
                    { value: 'facture', label: L('Facture', 'Счёт', 'Facture', 'Facture') },
                    { value: 'odr', label: 'ODR' },
                  ]}
                  triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold text-[var(--foreground)]"
                />
              </div>

              <div className="w-40">
                <ThemedSelect
                  testId="billing-filter-status"
                  ariaLabel={L('Filtrer par statut', 'Фильтр по статусу', 'Զտել ըստ կարգավիճակի', 'სტატუსის ფილტრი')}
                  value={statusFilter}
                  onChange={(val) => setStatusFilter(val as 'all' | BillingDocumentStatus)}
                  options={[
                    { value: 'all', label: L('Tous statuts', 'Все статусы', 'Բոլոր կարգավիճակները', 'ყველა სტატუსი') },
                    ...ALL_STATUSES.map((s) => ({
                      value: s,
                      label: getBillingStatusLabel(s, lang),
                    })),
                  ]}
                  triggerClassName="w-full h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/40 text-xs font-semibold text-[var(--foreground)]"
                />
              </div>

              {(searchQuery || typeFilter !== 'all' || statusFilter !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setTypeFilter('all');
                    setStatusFilter('all');
                  }}
                  className="h-9 px-3 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/50 hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition cursor-pointer"
                >
                  {L('Réinit.', 'Сброс', 'Մաքրել', 'გასუფთავება')}
                </button>
              )}
            </div>
          </div>

          {/* Status Legend Bar */}
          <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)]/70 bg-[var(--card)]/70 px-3.5 py-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
            <span>{L('Statuts :', 'Статусы:', 'Կարգավիճակներ՝', 'სტატუსები:')}</span>
            {ALL_STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setStatusFilter((prev) => (prev === s ? 'all' : s))}
                className={`inline-flex items-center gap-1.5 transition cursor-pointer ${
                  statusFilter === s
                    ? 'text-[var(--primary)] underline'
                    : 'hover:text-[var(--foreground)]'
                }`}
              >
                <span className={`w-1.5 h-3 rounded-full ${STATUS_DOT_COLORS[s]}`} />
                <span>{getBillingStatusLabel(s, lang)}</span>
              </button>
            ))}
          </div>

          {/* Ledger Table */}
          {filteredDocs.length === 0 ? (
            <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] py-14 px-6 text-center space-y-3">
              <FileText className="w-10 h-10 text-[var(--muted-foreground)]/40 mx-auto" />
              <div className="text-sm font-semibold text-[var(--foreground)]">
                {L(
                  'Aucun document pour cette période',
                  'Нет документов за выбранный период',
                  'Այս ժամանակաշրջանում փաստաթղթեր չկան',
                  'ამ პერიოდში დოკუმენტები არ არის'
                )}
              </div>
              <p className="text-xs text-[var(--muted-foreground)] max-w-md mx-auto">
                {L(
                  'Créez un devis, une facture ou un ordre de réparation, ou changez la période affichée.',
                  'Создайте новую смету, счёт или заказ-наряд (ODR) или выберите другой период.',
                  'Ստեղծեք նոր նախահաշիվ, հաշիվ կամ վերանորոգման պատվեր։',
                  'შექმენით ახალი ხარჯთაღრიცხვა, ინვოისი ან ODR, ან შეცვალეთ პერიოდი.'
                )}
              </p>
            </div>
          ) : (
            <div className="rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[780px] text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/40 text-[10px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">
                      <th className="py-3 px-4">{L('N°', '№', 'Համար', '№')}</th>
                      <th className="py-3 px-3">{L('Type', 'Тип', 'Տեսակ', 'ტიპი')}</th>
                      <th className="py-3 px-3">{L('Client', 'Клиент', 'Հաճախորդ', 'კლიენტი')}</th>
                      <th className="py-3 px-3">{L('Véhicule', 'Автомобиль', 'Ավտոմեքենա', 'ავტომობილი')}</th>
                      <th className="py-3 px-3">{L('Statut', 'Статус', 'Կարգավիճակ', 'სტატუსი')}</th>
                      <th className="py-3 px-3 text-right">{L('Total TTC', 'Сумма TTC', 'Ընդամենը TTC', 'სულ TTC')}</th>
                      <th className="py-3 px-3">{L('Date', 'Дата', 'Ամսաթիվ', 'თარიღი')}</th>
                      <th className="py-3 px-4 text-right">{L('Actions', 'Действия', 'Գործողություններ', 'მოქმედებები')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]/60">
                    {filteredDocs.map((doc) => {
                      const isDeleting = confirmDeleteId === doc.id;
                      const isDraft = doc.status === 'draft';
                      const vehicleSummary =
                        doc.vehicleLabel ||
                        [doc.vehicleMake, doc.vehicleModel].filter(Boolean).join(' ') ||
                        '—';
                      return (
                        <tr
                          key={doc.id}
                          data-testid={`billing-doc-row-${doc.id}`}
                          className="hover:bg-[var(--surface-muted)]/35 transition-colors"
                        >
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleOpenEdit(doc)}
                              className={`text-xs font-bold hover:underline cursor-pointer ${
                                isDraft
                                  ? 'italic text-[var(--warning)]'
                                  : 'font-mono text-[var(--foreground)]'
                              }`}
                            >
                              {doc.docNumber || 'Brouillon'}
                            </button>
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${getBillingTypeBadgeClass(
                                doc.type
                              )}`}
                            >
                              {getBillingTypeShortLabel(doc.type, lang)}
                            </span>
                          </td>
                          <td className="py-3 px-3">
                            <div className="text-xs font-semibold text-[var(--foreground)]">
                              {doc.clientName || 'Client'}
                            </div>
                            {doc.vehiclePlate && (
                              <div className="text-[10px] font-mono text-[var(--muted-foreground)] mt-0.5">
                                {doc.vehiclePlate}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-xs text-[var(--foreground)]">
                            {vehicleSummary}
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-bold uppercase tracking-wider ${getBillingStatusBadgeClass(
                                doc.status
                              )}`}
                            >
                              {getBillingStatusLabel(doc.status, lang)}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right text-xs font-bold tabular-nums text-[var(--foreground)]">
                            {formatEuro(doc.totalTtc)}
                          </td>
                          <td className="py-3 px-3 text-xs tabular-nums text-[var(--muted-foreground)]">
                            {formatShortDate(doc.issueDate)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            {isDeleting ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  data-testid={`billing-confirm-delete-${doc.id}`}
                                  onClick={() => handleDeleteDoc(doc.id)}
                                  className="p-1.5 rounded-lg bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/25 cursor-pointer"
                                  title={L('Confirmer la suppression', 'Подтвердить удаление', 'Հաստատել', 'დადასტურება')}
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="p-1.5 rounded-lg bg-[var(--surface-muted)] text-[var(--muted-foreground)] cursor-pointer"
                                  title={L('Annuler', 'Отмена', 'Չեղարկել', 'გაუქმება')}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1">
                                {doc.type !== 'facture' && doc.status !== 'converted' && (
                                  <button
                                    type="button"
                                    data-testid={`billing-convert-row-${doc.id}`}
                                    onClick={() => handleQuickConvert(doc)}
                                    disabled={convertingId === doc.id}
                                    title={L('Convertir en Facture', 'Преобразовать в счёт', 'Փոխարկել հաշվի', 'ინვოისად გარდაქმნა')}
                                    className="p-1.5 rounded-lg text-[var(--success)] hover:bg-[var(--success)]/12 transition cursor-pointer disabled:opacity-40"
                                  >
                                    <ArrowRightLeft className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  data-testid={`billing-preview-row-${doc.id}`}
                                  onClick={() => handlePreviewPdf(doc)}
                                  title={L('Aperçu PDF', 'Предпросмотр PDF', 'PDF նախադիտում', 'PDF გადახედვა')}
                                  className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--primary)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  data-testid={`billing-edit-row-${doc.id}`}
                                  onClick={() => handleOpenEdit(doc)}
                                  title={L('Modifier', 'Редактировать', 'Խմբագրել', 'რედაქტირება')}
                                  className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  data-testid={`billing-delete-row-${doc.id}`}
                                  onClick={() => setConfirmDeleteId(doc.id)}
                                  title={L('Supprimer', 'Удалить', 'Ջնջել', 'წაშლა')}
                                  className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/12 transition cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* In-app Clean White-Sheet Preview Modal (zero iframe, works cleanly in preview & print) */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          data-testid="billing-pdf-preview-modal"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4"
        >
          <div className="w-full max-w-4xl rounded-[var(--ag-card-radius)] border border-[var(--border)] bg-[var(--card)] shadow-2xl overflow-hidden flex flex-col max-h-[94vh]">
            <div className="px-4 py-3 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <span className="text-sm font-bold text-[var(--foreground)] truncate">
                  {previewDoc.docNumber || 'Brouillon'} · {previewDoc.clientName || 'Client'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="billing-pdf-download-btn"
                  onClick={handleDownloadPreviewPdf}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ag-button-radius)] bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold hover:opacity-90 transition cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{L('Télécharger', 'Скачать PDF', 'Ներբեռնել', 'ჩამოტვირთვა')}</span>
                </button>

                <button
                  type="button"
                  data-testid="billing-pdf-print-btn"
                  onClick={handlePrintPreview}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] bg-[var(--surface-muted)]/50 hover:bg-[var(--surface-muted)] text-xs font-semibold text-[var(--foreground)] transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{L('Imprimer', 'Печать', 'Տպել', 'ბეჭդვა')}</span>
                </button>

                <button
                  type="button"
                  data-testid="billing-pdf-close-btn"
                  onClick={handleClosePdfPreview}
                  aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
                  className="p-1.5 rounded-lg border border-[var(--border)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {printFallbackNotice && (
              <div
                role="status"
                data-testid="billing-print-fallback-notice"
                className={`px-4 py-2.5 border-b text-xs font-medium text-[var(--foreground)] flex flex-wrap items-center justify-between gap-2 ${
                  printFallbackNotice.kind === 'blocked'
                    ? 'border-[var(--warning)]/40 bg-[var(--warning)]/15'
                    : 'border-[var(--ag-info-color)]/40 bg-[var(--ag-info-color)]/15'
                }`}
              >
                <span className="flex-1 min-w-[220px]">{printFallbackNotice.message}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <a
                    href={printFallbackNotice.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="billing-print-open-tab-link"
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[var(--primary)] text-[var(--primary-foreground)] font-bold hover:opacity-90 transition"
                  >
                    <Printer className="w-3 h-3" />
                    <span>{L('Ouvrir la fiche', 'Открыть бланк', 'Բացել բլանկը', 'ბლანკის გახსნა')}</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => setPrintFallbackNotice(null)}
                    aria-label={L('Fermer', 'Закрыть', 'Փակել', 'დახურვა')}
                    className="p-1 rounded hover:bg-[var(--surface-muted)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            <div className="p-3 sm:p-6 overflow-y-auto bg-[var(--background)]/90 flex-1 min-h-0">
              <BillingPrintSheet
                billingDoc={previewDoc}
                garageSettings={garageSettings}
                garages={garages}
                settingsByGarageId={settingsByGarageId}
                variant="preview"
              />
            </div>
          </div>
        </div>
      )}

      {previewDoc &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid="billing-print-portal"
            data-billing-print-portal="true"
            className="hidden print:block bg-white text-slate-900"
          >
            <BillingPrintSheet
              billingDoc={previewDoc}
              garageSettings={garageSettings}
              garages={garages}
              settingsByGarageId={settingsByGarageId}
              variant="print"
            />
          </div>,
          document.body
        )}
    </div>
  );
};
