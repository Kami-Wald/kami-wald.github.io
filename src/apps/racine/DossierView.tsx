import { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FlaskConical,
  Plus,
  Search,
  Syringe,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { triggerBlobDownload } from '../../core/backup';
import { sendToAppInbox } from '../../core/bus';
import { formatBytes } from '../../core/storage';
import { useSuite } from '../../components/SuiteContext';
import {
  addMonthsIso,
  diffDaysIso,
  formatShortFrDate,
  todayIso,
} from './storage';
import {
  DOCUMENT_CATEGORY_LABELS,
  PRESET_BIOMARKERS,
  type DocumentCategory,
  type LabMarkerEntry,
  type PreventionReminder,
  type RacineProfile,
  type VaccineEntry,
  type VaultDocument,
} from './types';

interface DossierViewProps {
  profile: RacineProfile;
  discreet: boolean;
  onUpdateProfile: (updater: (prev: RacineProfile) => RacineProfile) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type DossierTab = 'vault' | 'labs' | 'vaccines';

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier.'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl: string, fallbackMime: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = header?.match(/data:([^;]+);/);
  const mime = mimeMatch?.[1] || fallbackMime || 'application/octet-stream';
  const binary = atob(b64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

export function DossierView({
  profile,
  discreet,
  onUpdateProfile,
  onNotify,
}: DossierViewProps) {
  const { openApp } = useSuite();
  const [tab, setTab] = useState<DossierTab>('vault');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Vault state
  const [docSearch, setDocSearch] = useState('');
  const [docCategoryFilter, setDocCategoryFilter] = useState<DocumentCategory | 'all'>('all');
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>('prescription');
  const [uploadTags, setUploadTags] = useState('');
  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);

  // Labs state
  const [markerName, setMarkerName] = useState(PRESET_BIOMARKERS[0].marker);
  const [customMarker, setCustomMarker] = useState('');
  const [markerValue, setMarkerValue] = useState('');
  const [markerUnit, setMarkerUnit] = useState(PRESET_BIOMARKERS[0].unit);
  const [markerMin, setMarkerMin] = useState(String(PRESET_BIOMARKERS[0].refMin ?? ''));
  const [markerMax, setMarkerMax] = useState(String(PRESET_BIOMARKERS[0].refMax ?? ''));
  const [markerDate, setMarkerDate] = useState(todayIso());
  const [markerLab, setMarkerLab] = useState('');
  const [selectedMarkerHistory, setSelectedMarkerHistory] = useState<string>('');

  // Vaccines & Prevention state
  const [vacName, setVacName] = useState('');
  const [vacDate, setVacDate] = useState(todayIso());
  const [vacNext, setVacNext] = useState('');
  const [vacBatch, setVacBatch] = useState('');
  const [prevTitle, setPrevTitle] = useState('');
  const [prevMonths, setPrevMonths] = useState('12');
  const [prevDoc, setPrevDoc] = useState('');

  const blurClass = discreet ? 'blur-md select-none transition-[filter] duration-150' : '';
  const today = todayIso();

  // Filtered vault documents
  const filteredDocs = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return [...profile.documents]
      .filter((d) => (docCategoryFilter === 'all' ? true : d.category === docCategoryFilter))
      .filter((d) =>
        q
          ? d.title.toLowerCase().includes(q) ||
            d.fileName.toLowerCase().includes(q) ||
            d.tags.some((t) => t.toLowerCase().includes(q))
          : true,
      )
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [profile.documents, docSearch, docCategoryFilter]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const tags = uploadTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const added: VaultDocument[] = [];

    for (const file of Array.from(files)) {
      if (file.size > 15 * 1024 * 1024) {
        onNotify(`« ${file.name} » dépasse 15 Mo (pense à le compresser dans Presse).`, 'error');
        continue;
      }
      const dataUrl = await fileToDataUrl(file);
      added.push({
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: file.name.replace(/\.[^.]+$/, ''),
        category: uploadCategory,
        date: todayIso(),
        tags,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        dataUrl,
        createdAt: new Date().toISOString(),
      });
    }

    if (added.length > 0) {
      onUpdateProfile((prev) => ({ ...prev, documents: [...added, ...prev.documents] }));
      setUploadTags('');
      onNotify(`${added.length} document(s) ajouté(s) au coffre local.`, 'success');
    }
  };

  const openDocumentInApp = (doc: VaultDocument, targetApp: 'marge' | 'presse') => {
    const blob = dataUrlToBlob(doc.dataUrl, doc.mimeType);
    sendToAppInbox({
      sourceAppId: 'racine',
      targetAppId: targetApp,
      file: blob,
      name: doc.fileName,
      note: `Depuis Racine (${DOCUMENT_CATEGORY_LABELS[doc.category]})`,
    });
    openApp(targetApp, targetApp === 'marge' ? 'library' : 'queue');
    onNotify(`« ${doc.fileName} » envoyé vers ${targetApp === 'marge' ? 'Marge' : 'Presse'}.`, 'success');
  };

  const deleteDocument = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      documents: prev.documents.filter((d) => d.id !== id),
    }));
    if (previewDoc?.id === id) setPreviewDoc(null);
  };

  // Lab markers grouped
  const groupedLabs = useMemo(() => {
    const map = new Map<string, LabMarkerEntry[]>();
    for (const item of profile.labResults) {
      const list = map.get(item.marker) ?? [];
      list.push(item);
      map.set(item.marker, list);
    }
    for (const [, list] of map) {
      list.sort((a, b) => a.date.localeCompare(b.date));
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [profile.labResults]);

  const handlePresetMarkerChange = (name: string) => {
    setMarkerName(name);
    const preset = PRESET_BIOMARKERS.find((p) => p.marker === name);
    if (preset) {
      setMarkerUnit(preset.unit);
      setMarkerMin(preset.refMin !== undefined ? String(preset.refMin) : '');
      setMarkerMax(preset.refMax !== undefined ? String(preset.refMax) : '');
    }
  };

  const handleAddLabResult = () => {
    const finalMarker = (customMarker.trim() || markerName).trim();
    const numeric = Number(markerValue.replace(',', '.'));
    if (!finalMarker || !Number.isFinite(numeric)) {
      onNotify('Indique un marqueur et une valeur numérique.', 'error');
      return;
    }
    const rMin = markerMin.trim() ? Number(markerMin.replace(',', '.')) : undefined;
    const rMax = markerMax.trim() ? Number(markerMax.replace(',', '.')) : undefined;

    const entry: LabMarkerEntry = {
      id: `lab-${Date.now()}`,
      date: markerDate || todayIso(),
      marker: finalMarker,
      value: numeric,
      unit: markerUnit.trim(),
      refMin: Number.isFinite(rMin) ? rMin : undefined,
      refMax: Number.isFinite(rMax) ? rMax : undefined,
      labName: markerLab.trim() || undefined,
    };

    onUpdateProfile((prev) => ({ ...prev, labResults: [...prev.labResults, entry] }));
    setMarkerValue('');
    setCustomMarker('');
    setSelectedMarkerHistory(finalMarker);
    onNotify(`Résultat « ${finalMarker} » enregistré.`, 'success');
  };

  const deleteLabResult = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      labResults: prev.labResults.filter((r) => r.id !== id),
    }));
  };

  // Vaccines & Prevention handlers
  const handleAddVaccine = () => {
    const clean = vacName.trim();
    if (!clean) {
      onNotify('Indique le nom du vaccin.', 'error');
      return;
    }
    const v: VaccineEntry = {
      id: `vac-${Date.now()}`,
      name: clean,
      date: vacDate || todayIso(),
      nextDueDate: vacNext || undefined,
      batch: vacBatch.trim() || undefined,
    };
    onUpdateProfile((prev) => ({ ...prev, vaccines: [v, ...prev.vaccines] }));
    setVacName('');
    setVacNext('');
    setVacBatch('');
    onNotify(`Vaccin « ${clean} » ajouté.`, 'success');
  };

  const handleAddPrevention = () => {
    const clean = prevTitle.trim();
    if (!clean) return;
    const months = Math.max(1, Number(prevMonths) || 12);
    const rem: PreventionReminder = {
      id: `prev-${Date.now()}`,
      title: clean,
      intervalMonths: months,
      practitioner: prevDoc.trim() || undefined,
      nextDueDate: addMonthsIso(today, months),
    };
    onUpdateProfile((prev) => ({ ...prev, prevention: [...prev.prevention, rem] }));
    setPrevTitle('');
    setPrevDoc('');
    onNotify(`Rappel « ${clean} » créé.`, 'success');
  };

  const markPreventionDone = (id: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      prevention: prev.prevention.map((p) =>
        p.id === id
          ? {
              ...p,
              lastDoneDate: today,
              nextDueDate: addMonthsIso(today, p.intervalMonths),
            }
          : p,
      ),
    }));
    onNotify('Rappel marqué effectué et prochain rendez-vous recalculé.', 'success');
  };

  const activeMarkerSeries = useMemo(() => {
    if (groupedLabs.length === 0) return null;
    const found = groupedLabs.find(([m]) => m === selectedMarkerHistory) ?? groupedLabs[0];
    return { marker: found[0], entries: found[1] };
  }, [groupedLabs, selectedMarkerHistory]);

  return (
    <div className="space-y-6">
      {/* Sub-navigation segmented tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--sk-surface-muted)]">
          <button
            type="button"
            onClick={() => setTab('vault')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'vault'
                ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Coffre documents ({profile.documents.length})</span>
          </button>

          {profile.modules.labResults && (
            <button
              type="button"
              onClick={() => setTab('labs')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'labs'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              <span>Bilans &amp; prises de sang ({profile.labResults.length})</span>
            </button>
          )}

          {profile.modules.vaccines && (
            <button
              type="button"
              onClick={() => setTab('vaccines')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'vaccines'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              <Syringe className="w-3.5 h-3.5" />
              <span>Vaccins &amp; prévention</span>
            </button>
          )}
        </div>
      </div>

      {/* TAB 1: VAULT */}
      {tab === 'vault' && (
        <div className="space-y-5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,image/*"
            className="hidden"
            onChange={(e) => {
              void handleUploadFiles(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Upload bar */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold">Ajouter une ordonnance, un bilan ou une radio</h3>
                <p className="text-xs text-[var(--sk-muted)]">
                  Conservés uniquement sur cet appareil (PDF, PNG, JPEG · max 15 Mo par fichier).
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importer PDF / Photo</span>
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Catégorie à l’import"
                value={uploadCategory}
                onChange={(e) => setUploadCategory(e.target.value as DocumentCategory)}
                className="h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              >
                {(Object.keys(DOCUMENT_CATEGORY_LABELS) as DocumentCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {DOCUMENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={uploadTags}
                onChange={(e) => setUploadTags(e.target.value)}
                placeholder="Mots-clés optionnels séparés par virgule (ex. cardiologie, 2026)…"
                className="flex-1 min-w-[220px] h-8 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>
          </section>

          {/* Filter & Documents list */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2.5">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={docSearch}
                  onChange={(e) => setDocSearch(e.target.value)}
                  placeholder="Rechercher dans le coffre…"
                  className="w-full h-8 pl-8 pr-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
              </div>

              <select
                aria-label="Filtrer par catégorie"
                value={docCategoryFilter}
                onChange={(e) =>
                  setDocCategoryFilter(e.target.value as DocumentCategory | 'all')
                }
                className="h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              >
                <option value="all">Toutes les catégories</option>
                {(Object.keys(DOCUMENT_CATEGORY_LABELS) as DocumentCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {DOCUMENT_CATEGORY_LABELS[cat]}
                  </option>
                ))}
              </select>
            </div>

            <div className={`divide-y divide-[var(--sk-border)] ${blurClass}`}>
              {filteredDocs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[var(--sk-muted)]">
                  Aucun document dans le coffre. Importe une ordonnance ou une prise de sang PDF
                  pour la retrouver en un clic.
                </div>
              ) : (
                filteredDocs.map((doc) => {
                  const isPdf = doc.mimeType.includes('pdf') || doc.fileName.toLowerCase().endsWith('.pdf');
                  return (
                    <div
                      key={doc.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                          {doc.title}
                        </p>
                        <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                          {DOCUMENT_CATEGORY_LABELS[doc.category]} · {formatShortFrDate(doc.date)} ·{' '}
                          {formatBytes(doc.size)}
                          {doc.tags.length > 0 ? ` · ${doc.tags.join(', ')}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc(doc)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Aperçu</span>
                        </button>
                        {isPdf && (
                          <button
                            type="button"
                            onClick={() => openDocumentInApp(doc, 'marge')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Marge</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openDocumentInApp(doc, 'presse')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <span>Presse</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            triggerBlobDownload(dataUrlToBlob(doc.dataUrl, doc.mimeType), doc.fileName)
                          }
                          aria-label={`Télécharger ${doc.fileName}`}
                          className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteDocument(doc.id)}
                          aria-label={`Supprimer ${doc.title}`}
                          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: LAB BIOMARKERS */}
      {tab === 'labs' && profile.modules.labResults && (
        <div className="space-y-5">
          {/* Add Lab Result */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3.5">
            <h3 className="text-sm font-semibold">Enregistrer un marqueur de prise de sang</h3>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <select
                aria-label="Marqueur biologique"
                value={markerName}
                onChange={(e) => handlePresetMarkerChange(e.target.value)}
                className="sm:col-span-3 h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              >
                {PRESET_BIOMARKERS.map((p) => (
                  <option key={p.marker} value={p.marker}>
                    {p.marker}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customMarker}
                onChange={(e) => setCustomMarker(e.target.value)}
                placeholder="Ou marqueur libre…"
                className="sm:col-span-2 h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="text"
                inputMode="decimal"
                value={markerValue}
                onChange={(e) => setMarkerValue(e.target.value)}
                placeholder="Valeur"
                className="sm:col-span-2 h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="text"
                value={markerUnit}
                onChange={(e) => setMarkerUnit(e.target.value)}
                placeholder="Unité"
                className="sm:col-span-1 h-9 px-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="text"
                inputMode="decimal"
                value={markerMin}
                onChange={(e) => setMarkerMin(e.target.value)}
                placeholder="Réf. min"
                className="sm:col-span-1 h-9 px-2 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="text"
                inputMode="decimal"
                value={markerMax}
                onChange={(e) => setMarkerMax(e.target.value)}
                placeholder="Réf. max"
                className="sm:col-span-1 h-9 px-2 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="date"
                aria-label="Date du bilan"
                value={markerDate}
                onChange={(e) => setMarkerDate(e.target.value)}
                className="sm:col-span-2 h-9 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="text"
                value={markerLab}
                onChange={(e) => setMarkerLab(e.target.value)}
                placeholder="Laboratoire ou remarque (optionnel)…"
                className="flex-1 max-w-sm h-8 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <button
                type="button"
                onClick={handleAddLabResult}
                className="inline-flex items-center gap-1 px-4 h-8 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Enregistrer</span>
              </button>
            </div>
          </section>

          {/* Summary cards with reference range bars */}
          <div className={`grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 ${blurClass}`}>
            {groupedLabs.map(([marker, entries]) => {
              const latest = entries[entries.length - 1];
              const prev = entries.length > 1 ? entries[entries.length - 2] : null;
              const inRange =
                (latest.refMin === undefined || latest.value >= latest.refMin) &&
                (latest.refMax === undefined || latest.value <= latest.refMax);

              // Position indicator within extended bar
              let pct = 50;
              if (latest.refMin !== undefined && latest.refMax !== undefined && latest.refMax > latest.refMin) {
                const span = latest.refMax - latest.refMin;
                const low = latest.refMin - span * 0.35;
                const high = latest.refMax + span * 0.35;
                pct = Math.max(4, Math.min(96, ((latest.value - low) / (high - low)) * 100));
              }

              return (
                <button
                  key={marker}
                  type="button"
                  onClick={() => setSelectedMarkerHistory(marker)}
                  className={`text-left rounded-xl border bg-[var(--sk-surface)] p-4 space-y-2.5 transition-colors cursor-pointer ${
                    activeMarkerSeries?.marker === marker
                      ? 'border-[var(--sk-accent)]'
                      : 'border-[var(--sk-border)] hover:border-[var(--sk-accent)]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-[var(--sk-ink)]">{marker}</span>
                    <span
                      className={`text-[11px] font-medium ${
                        inRange ? 'text-[var(--sk-accent)]' : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {inRange ? 'Dans la norme' : 'Hors borne réf.'}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between font-mono-tabular">
                    <span className="text-xl font-semibold text-[var(--sk-ink)]">
                      {latest.value} <span className="text-xs font-normal text-[var(--sk-muted)]">{latest.unit}</span>
                    </span>
                    <span className="text-xs text-[var(--sk-muted)]">
                      {formatShortFrDate(latest.date)}
                    </span>
                  </div>

                  {latest.refMin !== undefined && latest.refMax !== undefined && (
                    <div className="space-y-1">
                      <div className="relative h-2 rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
                        {/* Reference zone highlight (center ~58%) */}
                        <div className="absolute inset-y-0 left-[21%] right-[21%] bg-[var(--sk-accent)]/20" />
                        <div
                          className={`absolute top-1/2 -translate-y-1/2 w-2.5 h-2.5 rounded-full border border-white ${
                            inRange ? 'bg-[var(--sk-accent)]' : 'bg-amber-600'
                          }`}
                          style={{ left: `calc(${pct}% - 5px)` }}
                        />
                      </div>
                      <p className="text-[11px] text-[var(--sk-muted)] font-mono-tabular flex justify-between">
                        <span>
                          Réf. {latest.refMin} – {latest.refMax} {latest.unit}
                        </span>
                        {prev && (
                          <span>
                            Préc. {prev.value} ({formatShortFrDate(prev.date)})
                          </span>
                        )}
                      </p>
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {/* Selected marker history table */}
          {activeMarkerSeries && (
            <section className={`rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3 ${blurClass}`}>
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold">
                  Historique · {activeMarkerSeries.marker}
                </h4>
                <span className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                  {activeMarkerSeries.entries.length} bilan(s)
                </span>
              </div>
              <div className="divide-y divide-[var(--sk-border)] text-xs">
                {[...activeMarkerSeries.entries].reverse().map((r) => (
                  <div key={r.id} className="py-2 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-4 font-mono-tabular">
                      <span className="text-[var(--sk-muted)]">{formatShortFrDate(r.date)}</span>
                      <span className="font-semibold text-[var(--sk-ink)]">
                        {r.value} {r.unit}
                      </span>
                      {r.labName && <span className="text-[var(--sk-muted)]">{r.labName}</span>}
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteLabResult(r.id)}
                      aria-label="Supprimer ce résultat"
                      className="p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* TAB 3: VACCINES & PREVENTION */}
      {tab === 'vaccines' && profile.modules.vaccines && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Carnet vaccinal */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Carnet vaccinal</h3>
              <p className="text-xs text-[var(--sk-muted)]">
                Historique des injections et suivi automatique des rappels.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={vacName}
                onChange={(e) => setVacName(e.target.value)}
                placeholder="Vaccin (ex. DTP, Coqueluche, Grippe…)"
                className="sm:col-span-2 h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <label className="text-[11px] text-[var(--sk-muted)] space-y-1">
                <span>Date d’injection</span>
                <input
                  type="date"
                  value={vacDate}
                  onChange={(e) => setVacDate(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                />
              </label>
              <label className="text-[11px] text-[var(--sk-muted)] space-y-1">
                <span>Prochain rappel (optionnel)</span>
                <input
                  type="date"
                  value={vacNext}
                  onChange={(e) => setVacNext(e.target.value)}
                  className="w-full h-8 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                />
              </label>
              <input
                type="text"
                value={vacBatch}
                onChange={(e) => setVacBatch(e.target.value)}
                placeholder="N° de lot / note"
                className="h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <button
                type="button"
                onClick={handleAddVaccine}
                className="h-8 px-3 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] cursor-pointer"
              >
                + Ajouter vaccin
              </button>
            </div>

            <div className={`divide-y divide-[var(--sk-border)] ${blurClass}`}>
              {profile.vaccines.length === 0 ? (
                <p className="py-4 text-xs text-[var(--sk-muted)]">Aucun vaccin enregistré.</p>
              ) : (
                profile.vaccines.map((v) => {
                  const days = v.nextDueDate ? diffDaysIso(today, v.nextDueDate) : null;
                  const statusLabel =
                    days === null
                      ? 'Enregistré'
                      : days < 0
                        ? 'À renouveler'
                        : days <= 90
                          ? `Rappel dans ${days} j.`
                          : 'À jour';
                  return (
                    <div key={v.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-[var(--sk-ink)]">{v.name}</p>
                        <p className="text-[var(--sk-muted)] font-mono-tabular mt-0.5">
                          Fait le {formatShortFrDate(v.date)}
                          {v.nextDueDate ? ` · Rappel ${formatShortFrDate(v.nextDueDate)}` : ''}
                          {v.batch ? ` · Lot ${v.batch}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-medium ${
                            days !== null && days <= 90
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-[var(--sk-accent)]'
                          }`}
                        >
                          {statusLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfile((prev) => ({
                              ...prev,
                              vaccines: prev.vaccines.filter((x) => x.id !== v.id),
                            }))
                          }
                          aria-label={`Supprimer ${v.name}`}
                          className="p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>

          {/* Rappels de prévention */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Rappels de prévention</h3>
              <p className="text-xs text-[var(--sk-muted)]">
                Dentiste, ophtalmo, bilan sanguin… coche « Fait » pour replanifier automatiquement.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={prevTitle}
                onChange={(e) => setPrevTitle(e.target.value)}
                placeholder="ex. Dermatologue, Gynécologue…"
                className="sm:col-span-5 h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="number"
                min={1}
                value={prevMonths}
                onChange={(e) => setPrevMonths(e.target.value)}
                placeholder="Mois"
                className="sm:col-span-2 h-8 px-2 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <input
                type="text"
                value={prevDoc}
                onChange={(e) => setPrevDoc(e.target.value)}
                placeholder="Praticien"
                className="sm:col-span-3 h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <button
                type="button"
                onClick={handleAddPrevention}
                className="sm:col-span-2 h-8 px-2.5 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] cursor-pointer"
              >
                + Ajouter
              </button>
            </div>

            <div className={`divide-y divide-[var(--sk-border)] ${blurClass}`}>
              {profile.prevention.map((p) => {
                const days = p.nextDueDate ? diffDaysIso(today, p.nextDueDate) : null;
                return (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--sk-ink)]">{p.title}</p>
                      <p className="text-[var(--sk-muted)] font-mono-tabular mt-0.5">
                        Tous les {p.intervalMonths} mois
                        {p.lastDoneDate ? ` · Dernier : ${formatShortFrDate(p.lastDoneDate)}` : ''}
                        {p.nextDueDate
                          ? ` · Prochain : ${formatShortFrDate(p.nextDueDate)}${
                              days !== null && days < 0 ? ' (en retard)' : ''
                            }`
                          : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => markPreventionDone(p.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                        <span>Fait</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateProfile((prev) => ({
                            ...prev,
                            prevention: prev.prevention.filter((x) => x.id !== p.id),
                          }))
                        }
                        aria-label={`Supprimer ${p.title}`}
                        className="p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Document Inline Preview Modal */}
      {previewDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewDoc.title}
          onClick={() => setPreviewDoc(null)}
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl h-[82vh] rounded-2xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-3.5 border-b border-[var(--sk-border)] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold truncate">{previewDoc.title}</h3>
                <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                  {DOCUMENT_CATEGORY_LABELS[previewDoc.category]} · {previewDoc.fileName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Fermer l’aperçu"
                className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 bg-[var(--sk-bg)] p-3 overflow-auto flex items-center justify-center">
              {previewDoc.mimeType.startsWith('image/') ? (
                <img
                  src={previewDoc.dataUrl}
                  alt={previewDoc.title}
                  className="max-w-full max-h-full object-contain rounded-lg"
                />
              ) : previewDoc.mimeType.includes('pdf') ? (
                <iframe
                  title={previewDoc.title}
                  src={previewDoc.dataUrl}
                  className="w-full h-full rounded-lg border border-[var(--sk-border)] bg-white"
                />
              ) : (
                <p className="text-xs text-[var(--sk-muted)]">
                  Aperçu direct non disponible pour ce format. Utilise le bouton Télécharger.
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
