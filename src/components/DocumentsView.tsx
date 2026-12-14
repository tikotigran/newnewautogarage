import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  FileCheck2,
  FilePlus2,
  FileText,
  History,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Search,
  Sparkles,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import {
  DocumentBindingType,
  DocumentHistoryAction,
  DocumentHistoryEvent,
  GarageDocument,
  GarageDocumentCategory,
  Purchase,
  Vehicle,
} from '../types/garage';
import {
  computeMissingDocumentReminders,
  DOCUMENT_CATEGORIES,
  extractUniqueClients,
  formatFileSize,
  formatVehicleSummaryLabel,
  getDocumentCategoryCounts,
  getDocumentCategoryLabel,
  MissingDocumentReminder,
  searchAndFilterDocuments,
} from '../utils/documents';
import { triggerDocumentDownload } from '../utils/documentFileHelpers';
import { deleteGarageDocument } from '../services/documentService';
import { getIntlLocale, pickLocalized } from '../utils/i18nUtils';
import { useI18n } from '../i18n/I18nContext';
import { ThemedSelect } from './ThemedSelect';
import { DocumentCard } from './DocumentCard';
import { DocumentUploadModal, DocumentUploadPreset } from './DocumentUploadModal';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { getNoAutofillProps } from '../utils/formAutofillUtils';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';

interface DocumentsViewProps {
  vehicles: Vehicle[];
  purchases: Purchase[];
  documents: GarageDocument[];
  historyEvents: DocumentHistoryEvent[];
  userId: string;
  userEmail?: string | null;
  activeGarageId: string | null;
  onSelectVehicle: (vehicle: Vehicle) => void;
  onSeedDocuments: () => Promise<void>;
  onOpenCerfaGenerator?: (vehicle?: Vehicle) => void;
}

type DocumentsTab = 'library' | 'missing' | 'history';

function formatDocumentListDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const trimmed = dateStr.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}.${isoMatch[2]}.${isoMatch[1]}`;
  }
  return trimmed;
}

function getActionBadgeStyle(action: DocumentHistoryAction): string {
  switch (action) {
    case 'uploaded':
      return 'bg-[var(--ag-profit-color)]/15 text-[var(--ag-profit-color)] border-[var(--ag-profit-color)]/30';
    case 'downloaded':
      return 'bg-[var(--ag-info-color)]/15 text-[var(--ag-info-color)] border-[var(--ag-info-color)]/30';
    case 'linked':
      return 'bg-[var(--primary)]/15 text-[var(--primary)] border-[var(--primary)]/30';
    case 'updated':
      return 'bg-[var(--warning)]/15 text-[var(--warning)] border-[var(--warning)]/30';
    case 'deleted':
      return 'bg-[var(--ag-expense-color)]/15 text-[var(--ag-expense-color)] border-[var(--ag-expense-color)]/30';
    default:
      return 'bg-[var(--surface-muted)] text-[var(--foreground)] border-[var(--border)]';
  }
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  vehicles,
  purchases,
  documents,
  historyEvents,
  userId,
  userEmail,
  activeGarageId,
  onSelectVehicle,
  onSeedDocuments,
  onOpenCerfaGenerator,
}) => {
  const { lang, t } = useI18n();

  const [activeTab, setActiveTab] = useState<DocumentsTab>('library');
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | GarageDocumentCategory>('all');
  const [bindingFilter, setBindingFilter] = useState<'all' | DocumentBindingType>('all');
  const [vehicleFilter, setVehicleFilter] = useState('');
  const [clientFilter, setClientFilter] = useState('');
  const [historyActionFilter, setHistoryActionFilter] = useState<'all' | DocumentHistoryAction>('all');
  const [isSeedingDocs, setIsSeedingDocs] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingDocId, setDeletingDocId] = useState<string | null>(null);

  // Upload / Edit modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<GarageDocument | null>(null);
  const [uploadPreset, setUploadPreset] = useState<DocumentUploadPreset | null>(null);

  // Preview Modal state
  const [previewDoc, setPreviewDoc] = useState<GarageDocument | null>(null);

  // Cerfa vehicle selector state (avoids silently picking vehicles[0])
  const [isCerfaPickerOpen, setIsCerfaPickerOpen] = useState(false);
  const [cerfaSearchQuery, setCerfaSearchQuery] = useState('');

  useBodyScrollLock(isCerfaPickerOpen);

  const filteredCerfaVehicles = useMemo(() => {
    const q = cerfaSearchQuery.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v) => {
      const hay = `${v.make} ${v.model} ${v.trim || ''} ${v.registrationNumber || ''} ${v.vin || ''} ${v.year}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vehicles, cerfaSearchQuery]);

  const uniqueClients = useMemo(
    () => extractUniqueClients(vehicles, documents),
    [vehicles, documents]
  );

  const missingReminders = useMemo(
    () => computeMissingDocumentReminders({ vehicles, documents, purchases }),
    [vehicles, documents, purchases]
  );

  const categoryCounts = useMemo(
    () => getDocumentCategoryCounts(documents),
    [documents]
  );

  const filteredDocuments = useMemo(
    () =>
      searchAndFilterDocuments({
        documents,
        query: searchQuery,
        category: categoryFilter,
        bindingType: bindingFilter,
        vehicleId: vehicleFilter,
        clientName: clientFilter,
      }),
    [documents, searchQuery, categoryFilter, bindingFilter, vehicleFilter, clientFilter]
  );

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return historyEvents.filter((ev) => {
      if (historyActionFilter !== 'all' && ev.action !== historyActionFilter) return false;
      if (!q) return true;
      const hay = [
        ev.documentTitle,
        ev.vehicleLabel || '',
        ev.clientName || '',
        ev.actorEmail || '',
        ev.details || '',
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [historyEvents, historyActionFilter, searchQuery]);

  const kpiCoveredVehicles = useMemo(() => {
    const set = new Set<string>();
    for (const d of documents) {
      if (d.vehicleId) set.add(d.vehicleId);
    }
    return set.size;
  }, [documents]);

  const openCreateModal = (preset?: DocumentUploadPreset) => {
    setEditingDoc(null);
    setUploadPreset(preset || null);
    setIsModalOpen(true);
  };

  const openEditModal = (doc: GarageDocument) => {
    setEditingDoc(doc);
    setUploadPreset(null);
    setIsModalOpen(true);
  };

  const handleDownloadDocument = async (doc: GarageDocument) => {
    await triggerDocumentDownload(doc, userEmail);
  };

  const handleSeedDemo = async () => {
    setIsSeedingDocs(true);
    try {
      await onSeedDocuments();
    } finally {
      setIsSeedingDocs(false);
    }
  };

  const handleUploadFromReminder = (reminder: MissingDocumentReminder) => {
    openCreateModal({
      category: reminder.category,
      vehicleId: reminder.vehicleId,
      clientName: reminder.clientName,
      bindingType: 'vehicle',
    });
  };

  const getHistoryActionLabel = (action: DocumentHistoryAction): string => {
    switch (action) {
      case 'uploaded':
        return t('docsActionUploaded');
      case 'updated':
        return t('docsActionUpdated');
      case 'downloaded':
        return t('docsActionDownloaded');
      case 'linked':
        return t('docsActionLinked');
      case 'deleted':
        return t('docsActionDeleted');
      default:
        return action;
    }
  };

  return (
    <div data-testid="documents-view" className="space-y-4 animate-fade-in">
      {/* Top Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-[var(--ag-button-radius)] bg-[var(--primary)]/15 text-[var(--primary)] border border-[var(--primary)]/30 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-extrabold tracking-tight text-[var(--foreground)]">
                {t('docsPageTitle')}
              </h2>
              <p className="text-xs text-[var(--muted-foreground)]">
                {t('docsPageSubtitle')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {documents.length === 0 && (
            <button
              type="button"
              data-testid="seed-demo-docs-btn"
              onClick={handleSeedDemo}
              disabled={isSeedingDocs}
              className="inline-flex items-center gap-1.5 h-9 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)] hover:opacity-90 transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isSeedingDocs ? t('loading') : t('seedDemoDocsBtn')}</span>
            </button>
          )}

          {onOpenCerfaGenerator && (
            <button
              type="button"
              data-testid="open-cerfa-generator-btn"
              onClick={() => {
                if (vehicles.length <= 1) {
                  onOpenCerfaGenerator(vehicles[0]);
                  return;
                }
                setCerfaSearchQuery('');
                setIsCerfaPickerOpen(true);
              }}
              className="inline-flex items-center gap-1.5 h-9 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition cursor-pointer"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-[var(--primary)]" />
              <span>{t('cerfaGeneratorBtn')}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="new-document-btn"
            onClick={() => openCreateModal()}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm hover:opacity-95 transition cursor-pointer"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>{t('newDocumentBtn')}</span>
          </button>
        </div>
      </div>

      {/* 4-Card KPI Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)] font-medium">
            <span>{t('docsKpiTotal')}</span>
            <FileText className="w-4 h-4 text-[var(--primary)]" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[var(--foreground)] tabular-nums">
            {documents.length}
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)] font-medium">
            <span>{t('docsKpiLinkedVehicles')}</span>
            <Car className="w-4 h-4 text-[var(--ag-info-color)]" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[var(--foreground)] tabular-nums">
            {kpiCoveredVehicles}
            <span className="text-sm font-semibold text-[var(--muted-foreground)]">
              {' '}
              / {vehicles.length}
            </span>
          </div>
        </div>

        <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4">
          <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)] font-medium">
            <span>{t('docsKpiLinkedClients')}</span>
            <User className="w-4 h-4 text-[var(--primary)]" />
          </div>
          <div className="mt-1.5 text-2xl font-extrabold text-[var(--foreground)] tabular-nums">
            {uniqueClients.length}
          </div>
        </div>

        <button
          type="button"
          onClick={() => setActiveTab('missing')}
          className={`text-left bg-[var(--card)] border rounded-[var(--ag-card-radius)] p-4 transition ${
            missingReminders.length > 0
              ? 'border-[var(--warning)]/40 hover:border-[var(--warning)]'
              : 'border-[var(--ag-profit-color)]/40 hover:border-[var(--ag-profit-color)]'
          }`}
        >
          <div className="flex items-center justify-between text-xs text-[var(--muted-foreground)] font-medium">
            <span>{t('docsKpiMissing')}</span>
            {missingReminders.length > 0 ? (
              <AlertTriangle className="w-4 h-4 text-[var(--warning)]" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[var(--ag-profit-color)]" />
            )}
          </div>
          <div
            data-testid="missing-docs-kpi-count"
            className={`mt-1.5 text-2xl font-extrabold tabular-nums ${
              missingReminders.length > 0 ? 'text-[var(--warning)]' : 'text-[var(--ag-profit-color)]'
            }`}
          >
            {missingReminders.length}
          </div>
        </button>
      </div>

      {/* Missing Document Alert Strip (when on Library tab & reminders exist) */}
      {activeTab === 'library' && missingReminders.length > 0 && (
        <div
          data-testid="missing-docs-alert-banner"
          className="bg-[var(--warning)]/10 border border-[var(--warning)]/30 rounded-[var(--ag-card-radius)] p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-[var(--warning)] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="text-sm font-bold text-[var(--foreground)]">
                {t('docsMissingBannerTitle')} ({missingReminders.length})
              </div>
              <div className="text-xs text-[var(--muted-foreground)]">
                <span className="font-semibold text-[var(--foreground)]">
                  {missingReminders[0].vehicleLabel}
                </span>{' '}
                — {getDocumentCategoryLabel(missingReminders[0].category, lang)}:{' '}
                {pickLocalized(lang, {
                  fr: missingReminders[0].reasonFr,
                  ru: missingReminders[0].reasonRu,
                  hy: missingReminders[0].reasonHy,
                  ka: missingReminders[0].reasonKa,
                })}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleUploadFromReminder(missingReminders[0])}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90 transition"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{t('docsUploadNowBtn')}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('missing')}
              className="px-3 py-1.5 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--card)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)]/50 transition"
            >
              {pickLocalized(lang, {
                fr: `Tout voir (${missingReminders.length})`,
                ru: `Показать все (${missingReminders.length})`,
                hy: `Տեսնել բոլորը (${missingReminders.length})`,
                ka: `ყველას ნახვა (${missingReminders.length})`,
              })}
            </button>
          </div>
        </div>
      )}

      {/* Main Navigation Tabs + Library View Mode Switcher */}
      <div
        data-testid="documents-tabs"
        className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3"
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="tab-docs-library"
            onClick={() => setActiveTab('library')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold border transition ${
              activeTab === 'library'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-sm'
                : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>{t('docsTabLibrary')}</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                activeTab === 'library'
                  ? 'bg-[var(--primary-foreground)]/20 text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-muted)] text-[var(--foreground)]'
              }`}
            >
              {documents.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="tab-docs-missing"
            onClick={() => setActiveTab('missing')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold border transition ${
              activeTab === 'missing'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-sm'
                : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{t('docsTabMissing')}</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                missingReminders.length > 0 && activeTab !== 'missing'
                  ? 'bg-[var(--warning)]/20 text-[var(--warning)]'
                  : activeTab === 'missing'
                  ? 'bg-[var(--primary-foreground)]/20 text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-muted)] text-[var(--foreground)]'
              }`}
            >
              {missingReminders.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="tab-docs-history"
            onClick={() => setActiveTab('history')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold border transition ${
              activeTab === 'history'
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] shadow-sm'
                : 'bg-[var(--card)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>{t('docsTabHistory')}</span>
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums ${
                activeTab === 'history'
                  ? 'bg-[var(--primary-foreground)]/20 text-[var(--primary-foreground)]'
                  : 'bg-[var(--surface-muted)] text-[var(--foreground)]'
              }`}
            >
              {historyEvents.length}
            </span>
          </button>
        </div>

        {activeTab === 'library' && (
          <div
            role="group"
            aria-label={pickLocalized(lang, {
              fr: 'Mode d’affichage',
              ru: 'Вид отображения',
              hy: 'Ցուցադրման տեսակ',
              ka: 'ჩვენების რეჟიმი',
            })}
            className="flex items-center bg-[var(--background)] p-0.5 rounded-[var(--ag-button-radius)] border border-[var(--border)] shrink-0"
          >
            <button
              type="button"
              data-testid="docs-view-list-btn"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              }`}
            >
              <List className="w-3.5 h-3.5" />
              <span>{t('viewList')}</span>
            </button>
            <button
              type="button"
              data-testid="docs-view-grid-btn"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[var(--primary)] text-[var(--primary-foreground)] shadow-sm'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>
                {pickLocalized(lang, {
                  fr: 'Cartes',
                  ru: 'Карточки',
                  hy: 'Քարտեր',
                  ka: 'ბარათები',
                })}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* TAB 1: DOCUMENT LIBRARY */}
      {activeTab === 'library' && (
        <div className="space-y-4">
          {/* Search + Entity Binding Filters */}
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="docs-search-input"
                  {...getNoAutofillProps('docs-library-search', 'standard')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('docsSearchPlaceholder')}
                  className="w-full pl-9 pr-8 py-2 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] focus:outline-none focus:border-[var(--primary)]"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <ThemedSelect
                testId="docs-binding-filter"
                ariaLabel={t('docsAllBindings')}
                value={bindingFilter}
                onChange={(v) => setBindingFilter(v as 'all' | DocumentBindingType)}
                options={[
                  { value: 'all', label: t('docsAllBindings') },
                  { value: 'vehicle', label: t('docsBindingVehicle') },
                  { value: 'client', label: t('docsBindingClient') },
                ]}
                triggerClassName="w-full bg-[var(--background)] text-xs font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-3 py-2"
              />

              <ThemedSelect
                testId="docs-vehicle-filter"
                ariaLabel={t('docsAllVehicles')}
                value={vehicleFilter}
                onChange={(v) => setVehicleFilter(v)}
                options={[
                  { value: '', label: t('docsAllVehicles') },
                  ...vehicles.map((v) => ({
                    value: v.id,
                    label: formatVehicleSummaryLabel(v),
                  })),
                ]}
                triggerClassName="w-full bg-[var(--background)] text-xs font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-3 py-2"
              />

              <ThemedSelect
                testId="docs-client-filter"
                ariaLabel={t('docsAllClients')}
                value={clientFilter}
                onChange={(v) => setClientFilter(v)}
                options={[
                  { value: '', label: t('docsAllClients') },
                  ...uniqueClients.map((c) => ({
                    value: c.name,
                    label: c.name,
                  })),
                ]}
                triggerClassName="w-full bg-[var(--background)] text-xs font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-3 py-2"
              />
            </div>

            {/* 10 Categories Horizontal Filter Grid */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                data-testid="cat-filter-all"
                onClick={() => setCategoryFilter('all')}
                className={`px-2.5 py-1.5 rounded-[var(--ag-button-radius)] text-[11px] font-bold border transition ${
                  categoryFilter === 'all'
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)]'
                    : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                }`}
              >
                {t('docsAllCategories')} ({categoryCounts.all || 0})
              </button>
              {DOCUMENT_CATEGORIES.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`cat-filter-${cat.id}`}
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`px-2.5 py-1.5 rounded-[var(--ag-button-radius)] text-[11px] font-semibold border transition ${
                    categoryFilter === cat.id
                      ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-bold'
                      : 'bg-[var(--surface-muted)] text-[var(--muted-foreground)] border-[var(--border)] hover:text-[var(--foreground)]'
                  }`}
                >
                  {getDocumentCategoryLabel(cat.id, lang)}{' '}
                  <span className="opacity-75 tabular-nums">({categoryCounts[cat.id] || 0})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Document Cards / Ledger */}
          {filteredDocuments.length === 0 ? (
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-10 text-center space-y-3">
              <FileText className="w-10 h-10 text-[var(--muted-foreground)] mx-auto opacity-60" />
              <p className="text-sm font-semibold text-[var(--muted-foreground)]">
                {t('docsNoDocsFound')}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openCreateModal()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)]"
                >
                  <FilePlus2 className="w-3.5 h-3.5" />
                  <span>{t('newDocumentBtn')}</span>
                </button>
                {documents.length === 0 && (
                  <button
                    type="button"
                    onClick={handleSeedDemo}
                    disabled={isSeedingDocs}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[var(--ag-button-radius)] text-xs font-semibold bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)]"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{t('seedDemoDocsBtn')}</span>
                  </button>
                )}
              </div>
            </div>
          ) : viewMode === 'grid' ? (
            <div
              data-testid="documents-list"
              className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
            >
              {filteredDocuments.map((doc) => {
                const boundVeh = doc.vehicleId
                  ? vehicles.find((v) => v.id === doc.vehicleId)
                  : undefined;

                return (
                  <DocumentCard
                    key={doc.id}
                    doc={doc}
                    boundVehicle={boundVeh}
                    onSelectVehicle={onSelectVehicle}
                    onPreview={setPreviewDoc}
                    onDownload={handleDownloadDocument}
                    onEdit={openEditModal}
                    onDelete={async (target) => {
                      await deleteGarageDocument(target, userEmail || undefined);
                    }}
                  />
                );
              })}
            </div>
          ) : (
            <div data-testid="documents-list" className="space-y-3">
              {/* Desktop Compact Table (>= md) */}
              <div className="hidden md:block bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/60 text-[var(--muted-foreground)] uppercase tracking-wider text-[10px] font-bold">
                        <th className="py-2.5 px-3.5">
                          {pickLocalized(lang, {
                            fr: 'Document',
                            ru: 'Документ',
                            hy: 'Փաստաթուղթ',
                            ka: 'დოკუმენტი',
                          })}
                        </th>
                        <th className="py-2.5 px-3">
                          {pickLocalized(lang, {
                            fr: 'Catégorie / Type',
                            ru: 'Категория / Тип',
                            hy: 'Կատեգորիա / Տեսակ',
                            ka: 'კატეგორია / ტიპი',
                          })}
                        </th>
                        <th className="py-2.5 px-3">
                          {pickLocalized(lang, {
                            fr: 'Véhicule',
                            ru: 'Автомобиль',
                            hy: 'Ավտոմեքենա',
                            ka: 'ავტომობილი',
                          })}
                        </th>
                        <th className="py-2.5 px-3">
                          {pickLocalized(lang, {
                            fr: 'Client / Fournisseur',
                            ru: 'Клиент / Поставщик',
                            hy: 'Հաճախորդ / Մատակարար',
                            ka: 'კლიენტი / მომწოდებელი',
                          })}
                        </th>
                        <th className="py-2.5 px-3 whitespace-nowrap">
                          {pickLocalized(lang, {
                            fr: 'Date',
                            ru: 'Дата',
                            hy: 'Ամսաթիվ',
                            ka: 'თარიღი',
                          })}
                        </th>
                        <th className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          {pickLocalized(lang, {
                            fr: 'Actions',
                            ru: 'Действия',
                            hy: 'Գործողություններ',
                            ka: 'ქმედებები',
                          })}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {filteredDocuments.map((doc) => {
                        const boundVeh = doc.vehicleId
                          ? vehicles.find((v) => v.id === doc.vehicleId)
                          : undefined;
                        const isImage = doc.mimeType.startsWith('image/');
                        const isConfirmingDelete = confirmDeleteId === doc.id;
                        const isDeleting = deletingDocId === doc.id;

                        return (
                          <tr
                            key={doc.id}
                            data-testid={`document-row-${doc.id}`}
                            className="hover:bg-[var(--ag-table-row-hover)] transition group"
                          >
                            {/* 1. Document */}
                            <td className="py-2.5 px-3.5">
                              <div className="flex items-center gap-2.5 min-w-[200px] max-w-[300px]">
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(doc)}
                                  title={`${t('docsPreviewBtn')} — ${doc.title}`}
                                  aria-label={`${t('docsPreviewBtn')} — ${doc.title}`}
                                  className="w-9 h-9 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-center overflow-hidden shrink-0 hover:border-[var(--primary)]/50 transition cursor-pointer"
                                >
                                  {isImage ? (
                                    <img
                                      src={doc.fileUrl}
                                      alt={doc.title}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <FileText className="w-4 h-4 text-[var(--ag-expense-color)]" />
                                  )}
                                </button>
                                <div className="min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewDoc(doc)}
                                    className="block font-bold text-[var(--foreground)] hover:text-[var(--primary)] transition text-left truncate max-w-full cursor-pointer"
                                  >
                                    {doc.title}
                                  </button>
                                  <div className="flex items-center gap-1.5 text-[11px] text-[var(--muted-foreground)] truncate">
                                    {isImage ? (
                                      <ImageIcon className="w-3 h-3 shrink-0" />
                                    ) : (
                                      <FileText className="w-3 h-3 shrink-0 opacity-70" />
                                    )}
                                    <span className="truncate" title={doc.fileName}>
                                      {doc.fileName}
                                    </span>
                                    <span className="opacity-60 shrink-0">·</span>
                                    <span className="tabular-nums shrink-0">
                                      {formatFileSize(doc.fileSize)}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>

                            {/* 2. Category / Type */}
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-bold bg-[var(--primary)]/12 text-[var(--primary)] border border-[var(--primary)]/25">
                                {getDocumentCategoryLabel(doc.category, lang)}
                              </span>
                            </td>

                            {/* 3. Vehicle */}
                            <td className="py-2.5 px-3">
                              {boundVeh ? (
                                <button
                                  type="button"
                                  onClick={() => onSelectVehicle(boundVeh)}
                                  className="inline-flex items-center gap-1.5 text-left font-semibold text-[var(--primary)] hover:underline cursor-pointer max-w-[230px]"
                                >
                                  <Car className="w-3.5 h-3.5 text-[var(--ag-info-color)] shrink-0" />
                                  <span className="truncate">
                                    {formatVehicleSummaryLabel(boundVeh)}
                                  </span>
                                </button>
                              ) : doc.vehicleLabel ? (
                                <span className="inline-flex items-center gap-1.5 font-medium text-[var(--foreground)] max-w-[230px]">
                                  <Car className="w-3.5 h-3.5 text-[var(--ag-info-color)] shrink-0" />
                                  <span className="truncate">{doc.vehicleLabel}</span>
                                </span>
                              ) : (
                                <span className="text-[var(--muted-foreground)]">—</span>
                              )}
                            </td>

                            {/* 4. Client / Supplier */}
                            <td className="py-2.5 px-3">
                              {doc.clientName ? (
                                <span className="inline-flex items-center gap-1.5 text-[var(--foreground)] font-medium max-w-[190px]">
                                  <User className="w-3.5 h-3.5 text-[var(--primary)] shrink-0" />
                                  <span className="truncate">{doc.clientName}</span>
                                </span>
                              ) : (
                                <span className="text-[var(--muted-foreground)]">—</span>
                              )}
                            </td>

                            {/* 5. Date */}
                            <td className="py-2.5 px-3 whitespace-nowrap text-[var(--muted-foreground)] tabular-nums font-medium">
                              {formatDocumentListDate(doc.documentDate)}
                            </td>

                            {/* 6. Actions */}
                            <td className="py-2.5 px-3.5 whitespace-nowrap text-right">
                              <div className="inline-flex items-center justify-end gap-1">
                                <button
                                  type="button"
                                  data-testid={`doc-preview-${doc.id}`}
                                  onClick={() => setPreviewDoc(doc)}
                                  title={`${t('docsPreviewBtn')} — ${doc.title}`}
                                  aria-label={`${t('docsPreviewBtn')} ${doc.title}`}
                                  className="p-1.5 rounded-[var(--ag-button-radius)] text-[var(--muted-foreground)] hover:text-[var(--primary)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  data-testid={`doc-download-${doc.id}`}
                                  onClick={() => handleDownloadDocument(doc)}
                                  title={`${t('docsDownloadBtn')} — ${doc.title}`}
                                  aria-label={`${t('docsDownloadBtn')} ${doc.title}`}
                                  className="p-1.5 rounded-[var(--ag-button-radius)] text-[var(--muted-foreground)] hover:text-[var(--ag-info-color)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                </button>

                                <button
                                  type="button"
                                  data-testid={`doc-edit-${doc.id}`}
                                  onClick={() => openEditModal(doc)}
                                  title={`${t('docsEditBtn')} — ${doc.title}`}
                                  aria-label={`${t('docsEditBtn')} — ${doc.title}`}
                                  className="p-1.5 rounded-[var(--ag-button-radius)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>

                                {isConfirmingDelete ? (
                                  <div className="inline-flex items-center gap-1 ml-0.5">
                                    <button
                                      type="button"
                                      data-testid={`doc-confirm-delete-${doc.id}`}
                                      disabled={isDeleting}
                                      onClick={async () => {
                                        setDeletingDocId(doc.id);
                                        try {
                                          await deleteGarageDocument(doc, userEmail || undefined);
                                        } finally {
                                          setDeletingDocId(null);
                                          setConfirmDeleteId(null);
                                        }
                                      }}
                                      className="px-2 py-1 rounded text-[10px] font-bold bg-red-600 text-white hover:bg-red-500 disabled:opacity-50 cursor-pointer"
                                    >
                                      {t('docsConfirmDeleteBtn')}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(null)}
                                      className="px-2 py-1 rounded text-[10px] font-semibold bg-[var(--surface-muted)] text-[var(--foreground)] cursor-pointer"
                                    >
                                      {t('docsCancelBtn')}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    data-testid={`doc-delete-${doc.id}`}
                                    onClick={() => setConfirmDeleteId(doc.id)}
                                    title={`${t('docsDeleteBtn')} — ${doc.title}`}
                                    aria-label={`${t('docsDeleteBtn')} — ${doc.title}`}
                                    className="p-1.5 rounded-[var(--ag-button-radius)] text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10 transition cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobile Compact List Cards (< md) */}
              <div className="md:hidden space-y-2.5" data-testid="documents-mobile-list">
                {filteredDocuments.map((doc) => {
                  const boundVeh = doc.vehicleId
                    ? vehicles.find((v) => v.id === doc.vehicleId)
                    : undefined;
                  const isImage = doc.mimeType.startsWith('image/');
                  const isConfirmingDelete = confirmDeleteId === doc.id;
                  const isDeleting = deletingDocId === doc.id;

                  return (
                    <article
                      key={doc.id}
                      data-testid={`document-mobile-row-${doc.id}`}
                      className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-3 space-y-2.5 shadow-sm"
                    >
                      <div className="flex items-start gap-2.5">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          aria-label={`${t('docsPreviewBtn')} — ${doc.title}`}
                          className="w-10 h-10 rounded-lg border border-[var(--border)] bg-[var(--surface-muted)] flex items-center justify-center overflow-hidden shrink-0"
                        >
                          {isImage ? (
                            <img
                              src={doc.fileUrl}
                              alt={doc.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileText className="w-4 h-4 text-[var(--ag-expense-color)]" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1 space-y-1">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="text-left text-xs font-bold text-[var(--foreground)] line-clamp-2"
                          >
                            {doc.title}
                          </button>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--primary)]/12 text-[var(--primary)] border border-[var(--primary)]/25">
                              {getDocumentCategoryLabel(doc.category, lang)}
                            </span>
                            <span className="text-[10px] text-[var(--muted-foreground)] truncate max-w-[160px]">
                              {doc.fileName} · {formatFileSize(doc.fileSize)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] bg-[var(--background)] border border-[var(--border)] rounded-lg px-2.5 py-2">
                        {boundVeh ? (
                          <button
                            type="button"
                            onClick={() => onSelectVehicle(boundVeh)}
                            className="inline-flex items-center gap-1 font-semibold text-[var(--primary)] hover:underline truncate max-w-full"
                          >
                            <Car className="w-3.5 h-3.5 text-[var(--ag-info-color)] shrink-0" />
                            <span className="truncate">{formatVehicleSummaryLabel(boundVeh)}</span>
                          </button>
                        ) : doc.vehicleLabel ? (
                          <span className="inline-flex items-center gap-1 font-medium text-[var(--foreground)] truncate max-w-full">
                            <Car className="w-3.5 h-3.5 text-[var(--ag-info-color)] shrink-0" />
                            <span className="truncate">{doc.vehicleLabel}</span>
                          </span>
                        ) : null}

                        {doc.clientName && (
                          <span className="inline-flex items-center gap-1 text-[var(--foreground)] truncate">
                            <User className="w-3 h-3 text-[var(--primary)] shrink-0" />
                            <span className="truncate">{doc.clientName}</span>
                          </span>
                        )}

                        <span className="inline-flex items-center gap-1 text-[var(--muted-foreground)] tabular-nums ml-auto shrink-0">
                          <Calendar className="w-3 h-3 shrink-0" />
                          {formatDocumentListDate(doc.documentDate)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] text-[11px] font-bold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)]"
                          >
                            <Eye className="w-3.5 h-3.5 text-[var(--primary)]" />
                            <span>{t('docsPreviewBtn')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadDocument(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[var(--ag-button-radius)] text-[11px] font-bold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)]"
                          >
                            <Download className="w-3.5 h-3.5 text-[var(--ag-info-color)]" />
                            <span>{t('docsDownloadBtn')}</span>
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(doc)}
                            aria-label={`${t('docsEditBtn')} — ${doc.title}`}
                            className="p-1.5 rounded-[var(--ag-button-radius)] text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)]"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          {isConfirmingDelete ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={isDeleting}
                                onClick={async () => {
                                  setDeletingDocId(doc.id);
                                  try {
                                    await deleteGarageDocument(doc, userEmail || undefined);
                                  } finally {
                                    setDeletingDocId(null);
                                    setConfirmDeleteId(null);
                                  }
                                }}
                                className="px-2 py-1 rounded text-[10px] font-bold bg-red-600 text-white hover:bg-red-500 disabled:opacity-50"
                              >
                                {t('docsConfirmDeleteBtn')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded text-[10px] font-semibold bg-[var(--surface-muted)] text-[var(--foreground)]"
                              >
                                {t('docsCancelBtn')}
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(doc.id)}
                              aria-label={`${t('docsDeleteBtn')} — ${doc.title}`}
                              className="p-1.5 rounded-[var(--ag-button-radius)] text-[var(--muted-foreground)] hover:text-[var(--ag-expense-color)] hover:bg-[var(--ag-expense-color)]/10"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: MISSING DOCUMENT REMINDERS */}
      {activeTab === 'missing' && (
        <div data-testid="missing-documents-panel" className="space-y-3">
          {missingReminders.length === 0 ? (
            <div className="bg-[var(--card)] border border-[var(--ag-profit-color)]/30 rounded-[var(--ag-card-radius)] p-10 text-center space-y-2">
              <CheckCircle2 className="w-10 h-10 text-[var(--ag-profit-color)] mx-auto" />
              <p className="text-sm font-bold text-[var(--foreground)]">
                {t('docsNoMissingAlerts')}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {missingReminders.map((rem) => {
                const boundVeh = vehicles.find((v) => v.id === rem.vehicleId);
                return (
                  <div
                    key={rem.id}
                    data-testid={`missing-reminder-${rem.id}`}
                    className={`bg-[var(--card)] border rounded-[var(--ag-card-radius)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      rem.severity === 'high'
                        ? 'border-[var(--ag-expense-color)]/40'
                        : 'border-[var(--warning)]/40'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <AlertTriangle
                        className={`w-5 h-5 shrink-0 mt-0.5 ${
                          rem.severity === 'high' ? 'text-[var(--ag-expense-color)]' : 'text-[var(--warning)]'
                        }`}
                      />
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          {boundVeh ? (
                            <button
                              type="button"
                              onClick={() => onSelectVehicle(boundVeh)}
                              className="text-sm font-bold text-[var(--primary)] hover:underline"
                            >
                              {rem.vehicleLabel}
                            </button>
                          ) : (
                            <span className="text-sm font-bold text-[var(--foreground)]">
                              {rem.vehicleLabel}
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-[var(--surface-muted)] text-[var(--foreground)] border border-[var(--border)]">
                            {getDocumentCategoryLabel(rem.category, lang)}
                          </span>
                          {rem.clientName && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[var(--muted-foreground)]">
                              <User className="w-3 h-3" />
                              {rem.clientName}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {pickLocalized(lang, {
                            fr: rem.reasonFr,
                            ru: rem.reasonRu,
                            hy: rem.reasonHy,
                            ka: rem.reasonKa,
                          })}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      data-testid={`upload-reminder-${rem.id}`}
                      onClick={() => handleUploadFromReminder(rem)}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-[var(--ag-button-radius)] text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-95 transition shrink-0"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      <span>{t('docsUploadNowBtn')}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: DOCUMENT HISTORY */}
      {activeTab === 'history' && (
        <div data-testid="document-history-panel" className="space-y-4">
          <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="text-sm font-bold text-[var(--foreground)] flex items-center gap-2">
              <History className="w-4 h-4 text-[var(--primary)]" />
              <span>{t('docsHistoryTabTitle')}</span>
            </h3>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  {...getNoAutofillProps('docs-history-search', 'standard')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('docsSearchPlaceholder')}
                  className="pl-8 pr-3 py-1.5 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)]"
                />
              </div>
              <ThemedSelect
                testId="docs-history-action-filter"
                ariaLabel={t('docsHistoryFilterAll')}
                value={historyActionFilter}
                onChange={(v) => setHistoryActionFilter(v as 'all' | DocumentHistoryAction)}
                options={[
                  { value: 'all', label: t('docsHistoryFilterAll') },
                  { value: 'uploaded', label: t('docsActionUploaded') },
                  { value: 'downloaded', label: t('docsActionDownloaded') },
                  { value: 'linked', label: t('docsActionLinked') },
                  { value: 'updated', label: t('docsActionUpdated') },
                  { value: 'deleted', label: t('docsActionDeleted') },
                ]}
                triggerClassName="bg-[var(--background)] text-xs font-semibold text-[var(--foreground)] border border-[var(--border)] rounded-[var(--ag-button-radius)] px-3 py-1.5"
              />
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] p-10 text-center text-sm text-[var(--muted-foreground)]">
              {t('docsNoHistory')}
            </div>
          ) : (
            <div className="bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[var(--border)] bg-[var(--surface-muted)]/60 text-[var(--muted-foreground)] uppercase tracking-wider text-[10px]">
                    <th className="py-2.5 px-4">
                      {pickLocalized(lang, {
                        fr: 'Date & Heure',
                        ru: 'Дата и время',
                        hy: 'Ամսաթիվ և ժամ',
                        ka: 'თარიღი და დრო',
                      })}
                    </th>
                    <th className="py-2.5 px-4">
                      {pickLocalized(lang, {
                        fr: 'Action',
                        ru: 'Действие',
                        hy: 'Գործողություն',
                        ka: 'ქმედება',
                      })}
                    </th>
                    <th className="py-2.5 px-4">
                      {pickLocalized(lang, {
                        fr: 'Document',
                        ru: 'Документ',
                        hy: 'Փաստաթուղթ',
                        ka: 'დოკუმენტი',
                      })}
                    </th>
                    <th className="py-2.5 px-4">
                      {pickLocalized(lang, {
                        fr: 'Liaison',
                        ru: 'Привязка',
                        hy: 'Կապակցում',
                        ka: 'ბმა',
                      })}
                    </th>
                    <th className="py-2.5 px-4">
                      {pickLocalized(lang, {
                        fr: 'Fichier / Utilisateur',
                        ru: 'Файл / Пользователь',
                        hy: 'Ֆայլ / Օգտատեր',
                        ka: 'ფაილი / მომხმარებელი',
                      })}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {filteredHistory.map((ev) => (
                    <tr
                      key={ev.id}
                      data-testid={`history-row-${ev.id}`}
                      className="hover:bg-[var(--surface-muted)]/40 transition"
                    >
                      <td className="py-2.5 px-4 whitespace-nowrap text-[var(--muted-foreground)] tabular-nums">
                        {new Date(ev.timestamp).toLocaleString(getIntlLocale(lang), {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </td>
                      <td className="py-2.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold border ${getActionBadgeStyle(
                            ev.action
                          )}`}
                        >
                          {getHistoryActionLabel(ev.action)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-[var(--foreground)]">
                          {ev.documentTitle}
                        </div>
                        <div className="text-[11px] text-[var(--muted-foreground)]">
                          {getDocumentCategoryLabel(ev.category, lang)}
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex flex-col gap-0.5">
                          {ev.vehicleLabel && (
                            <span className="inline-flex items-center gap-1 text-[var(--foreground)] font-medium">
                              <Car className="w-3 h-3 text-[var(--ag-info-color)]" />
                              {ev.vehicleLabel}
                            </span>
                          )}
                          {ev.clientName && (
                            <span className="inline-flex items-center gap-1 text-[var(--muted-foreground)]">
                              <User className="w-3 h-3 text-[var(--primary)]" />
                              {ev.clientName}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-[var(--muted-foreground)]">
                        {ev.details && <div className="truncate max-w-[200px]">{ev.details}</div>}
                        {ev.actorEmail && <div className="text-[10px] opacity-80">{ev.actorEmail}</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* UPLOAD / EDIT DOCUMENT MODAL */}
      <DocumentUploadModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        editingDoc={editingDoc}
        preset={uploadPreset}
        vehicles={vehicles}
        uniqueClients={uniqueClients}
        userId={userId}
        userEmail={userEmail}
        activeGarageId={activeGarageId}
      />

      {/* INLINE DOCUMENT PREVIEW MODAL */}
      <DocumentPreviewModal
        doc={previewDoc}
        historyEvents={historyEvents}
        onClose={() => setPreviewDoc(null)}
        onDownload={handleDownloadDocument}
      />

      {/* CERFA VEHICLE SELECTOR MODAL */}
      {isCerfaPickerOpen && onOpenCerfaGenerator && (
        <div
          data-testid="documents-cerfa-picker-modal"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fade-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) e.stopPropagation();
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="w-full max-w-lg bg-[var(--card)] border border-[var(--border)] rounded-[var(--ag-card-radius)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <FileCheck2 className="w-4 h-4 text-[var(--primary)] shrink-0" />
                <h3 className="text-sm font-extrabold text-[var(--foreground)] truncate">
                  {pickLocalized(lang, {
                    fr: 'Choisir le véhicule pour le Cerfa 15776*02',
                    ru: 'Выберите автомобиль для Cerfa 15776*02',
                    hy: 'Ընտրեք ավտոմեքենան Cerfa 15776*02-ի համար',
                    ka: 'აირჩიეთ ავტომობილი Cerfa 15776*02-ისთვის',
                  })}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsCerfaPickerOpen(false)}
                className="p-1.5 rounded-lg text-[var(--muted-foreground)] hover:text-[var(--foreground)] hover:bg-[var(--surface-muted)] transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[var(--muted-foreground)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  data-testid="documents-cerfa-picker-search"
                  value={cerfaSearchQuery}
                  onChange={(e) => setCerfaSearchQuery(e.target.value)}
                  placeholder={pickLocalized(lang, {
                    fr: 'Rechercher par marque, modèle, plaque ou VIN...',
                    ru: 'Поиск по марке, модели, госномеру или VIN...',
                    hy: 'Որոնել մակնիշով, մոդելով կամ համարանիշով...',
                    ka: 'ძებნა მარკით, მოდელით ან ნომრით...',
                  })}
                  {...getNoAutofillProps('cerfa_vehicle_picker_search')}
                  className="w-full h-9 pl-9 pr-3 rounded-[var(--ag-button-radius)] bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--foreground)] focus:outline-none focus:ring-1 focus:ring-[var(--primary)]"
                />
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border)]/60 border border-[var(--border)] rounded-[var(--ag-button-radius)] bg-[var(--background)]/40">
                {filteredCerfaVehicles.length === 0 ? (
                  <div className="py-8 text-center text-xs text-[var(--muted-foreground)]">
                    {pickLocalized(lang, {
                      fr: 'Aucun véhicule trouvé.',
                      ru: 'Автомобили не найдены.',
                      hy: 'Ավտոմեքենաներ չեն գտնվել:',
                      ka: 'ავტომობილები ვერ მოიძებნა.',
                    })}
                  </div>
                ) : (
                  filteredCerfaVehicles.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      data-testid={`documents-cerfa-picker-item-${v.id}`}
                      onClick={() => {
                        setIsCerfaPickerOpen(false);
                        onOpenCerfaGenerator(v);
                      }}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left hover:bg-[var(--surface-muted)]/60 transition cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--foreground)] truncate">
                          {formatVehicleSummaryLabel(v)}
                        </div>
                        <div className="text-[11px] text-[var(--muted-foreground)] font-mono truncate">
                          {[v.registrationNumber, v.vin].filter(Boolean).join(' · ') || '—'}
                        </div>
                      </div>
                      <span className="shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[var(--surface-muted)] text-[var(--primary)] border border-[var(--border)]">
                        {v.status === 'sold' ? 'Vendu' : 'Stock'}
                      </span>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
