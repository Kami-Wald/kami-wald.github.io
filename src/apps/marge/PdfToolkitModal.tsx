import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CopyPlus,
  Download,
  FileDown,
  Hash,
  Minimize2,
  Save,
  Scissors,
  ShieldCheck,
  X,
} from 'lucide-react';
import { triggerBlobDownload } from '../../core/backup';
import { formatBytes } from '../../core/storage';
import {
  buildChunkSplitPlan,
  compressPdfBlob,
  numberPdfPagesBlob,
  packageSplitPdfsAsZip,
  parseSplitRanges,
  splitPdfByPlan,
  watermarkPdfBlob,
  type CompressionPreset,
  type PageNumberOptions,
  type WatermarkOptions,
} from './pdfEngine';

export type PdfToolkitTab = 'watermark' | 'compress' | 'split' | 'numbers';

interface PdfToolkitModalProps {
  open: boolean;
  initialTab: PdfToolkitTab;
  originalBlob: Blob | null;
  docTitle: string;
  pageCount: number;
  onClose: () => void;
  onSaveSingleResult: (
    result: { blob: Blob; pageCount: number },
    mode: 'copy' | 'replace',
    suffix: string,
  ) => Promise<void>;
  onAddSplitResultsToLibrary: (
    parts: Array<{ label: string; blob: Blob; pageCount: number }>,
  ) => Promise<void>;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

const WATERMARK_PRESETS = [
  { label: 'Dossier location', text: 'UNIQUEMENT POUR DOSSIER LOCATION' },
  { label: 'Banque / Crédit', text: 'UNIQUEMENT POUR DOSSIER BANCAIRE' },
  { label: 'Copie justificative', text: 'COPIE CONFORME — USAGE ADMINISTRATIF' },
  { label: 'Confidentiel', text: 'CONFIDENTIEL — NE PAS DIFFUSER' },
];

const WATERMARK_COLORS = [
  { id: 'slate', label: 'Ardoise', hex: '#475569' },
  { id: 'crimson', label: 'Rouge sécurité', hex: '#B91C1C' },
  { id: 'sapin', label: 'Vert sapin', hex: '#176B5E' },
  { id: 'navy', label: 'Bleu encre', hex: '#1E3A8A' },
];

export function PdfToolkitModal({
  open,
  initialTab,
  originalBlob,
  docTitle,
  pageCount,
  onClose,
  onSaveSingleResult,
  onAddSplitResultsToLibrary,
  onNotify,
}: PdfToolkitModalProps) {
  const [tab, setTab] = useState<PdfToolkitTab>(initialTab);
  const [busy, setBusy] = useState(false);

  // 1. Watermark state
  const [wmText, setWmText] = useState('UNIQUEMENT POUR DOSSIER LOCATION');
  const [wmMode, setWmMode] = useState<WatermarkOptions['mode']>('tiled');
  const [wmOpacity, setWmOpacity] = useState(0.22);
  const [wmColor, setWmColor] = useState('#475569');
  const [wmFontSize, setWmFontSize] = useState(26);
  const [wmIncludeDate, setWmIncludeDate] = useState(true);

  // 2. Compress state
  const [compressPreset, setCompressPreset] = useState<CompressionPreset>('balanced');
  const [compressProgress, setCompressProgress] = useState<{ current: number; total: number } | null>(
    null,
  );
  const [compressedResult, setCompressedResult] = useState<{
    blob: Blob;
    pageCount: number;
    originalSize: number;
    compressedSize: number;
  } | null>(null);

  // 3. Split state
  const [splitMode, setSplitMode] = useState<'ranges' | 'chunks' | 'single'>('ranges');
  const [splitRangesRaw, setSplitRangesRaw] = useState(
    pageCount > 1 ? `1-${Math.max(1, Math.floor(pageCount / 2))}, ${Math.min(pageCount, Math.floor(pageCount / 2) + 1)}-${pageCount}` : '1',
  );
  const [chunkSize, setChunkSize] = useState(2);

  // 4. Page numbering state
  const [numPosition, setNumPosition] = useState<PageNumberOptions['position']>('bottom-right');
  const [numFormat, setNumFormat] = useState<PageNumberOptions['format']>('n-of-total');
  const [numStartFrom, setNumStartFrom] = useState(1);
  const [numFontSize, setNumFontSize] = useState(11);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
      setCompressedResult(null);
      setCompressProgress(null);
      setSplitRangesRaw(
        pageCount > 1
          ? `1-${Math.max(1, Math.floor(pageCount / 2))}, ${Math.min(pageCount, Math.floor(pageCount / 2) + 1)}-${pageCount}`
          : '1',
      );
      setNumStartFrom(1);
    }
  }, [open, initialTab, pageCount]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const splitPlan = useMemo(() => {
    if (splitMode === 'ranges') return parseSplitRanges(splitRangesRaw, pageCount);
    if (splitMode === 'chunks') return buildChunkSplitPlan(pageCount, chunkSize);
    return buildChunkSplitPlan(pageCount, 1);
  }, [splitMode, splitRangesRaw, chunkSize, pageCount]);

  if (!open || !originalBlob) return null;

  const cleanBaseName = docTitle.replace(/\.pdf$/i, '');

  // Watermark execution
  const handleRunWatermark = async (action: 'copy' | 'replace' | 'download') => {
    setBusy(true);
    try {
      const res = await watermarkPdfBlob(originalBlob, {
        text: wmText,
        mode: wmMode,
        opacity: wmOpacity,
        colorHex: wmColor,
        fontSize: wmFontSize,
        includeDate: wmIncludeDate,
      });
      if (action === 'download') {
        triggerBlobDownload(res.blob, `${cleanBaseName}-filigrane.pdf`);
        onNotify('PDF protégé par filigrane téléchargé.', 'success');
      } else {
        await onSaveSingleResult(res, action, ' (filigrane)');
        onClose();
      }
    } catch {
      onNotify('Impossible d’appliquer le filigrane sur ce PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // Compress execution (step 1: compute preview + sizes)
  const handleRunCompress = async () => {
    setBusy(true);
    setCompressedResult(null);
    try {
      const res = await compressPdfBlob(originalBlob, compressPreset, (current, total) => {
        setCompressProgress({ current, total });
      });
      setCompressedResult(res);
    } catch {
      onNotify('Échec de la compression de ce PDF.', 'error');
    } finally {
      setCompressProgress(null);
      setBusy(false);
    }
  };

  // Split execution
  const handleRunSplit = async (delivery: 'library' | 'zip') => {
    if (splitPlan.length === 0) return;
    setBusy(true);
    try {
      const parts = await splitPdfByPlan(originalBlob, splitPlan);
      if (delivery === 'zip') {
        const zipBlob = await packageSplitPdfsAsZip(parts, cleanBaseName);
        triggerBlobDownload(zipBlob, `${cleanBaseName}-decoupe.zip`);
        onNotify(`${parts.length} PDF téléchargés dans une archive ZIP.`, 'success');
        onClose();
      } else {
        await onAddSplitResultsToLibrary(parts);
        onClose();
      }
    } catch {
      onNotify('Impossible de découper ce PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  // Page numbering execution
  const handleRunNumbering = async (action: 'copy' | 'replace' | 'download') => {
    setBusy(true);
    try {
      const res = await numberPdfPagesBlob(originalBlob, {
        position: numPosition,
        format: numFormat,
        startFromPage: numStartFrom,
        fontSize: numFontSize,
      });
      if (action === 'download') {
        triggerBlobDownload(res.blob, `${cleanBaseName}-numerote.pdf`);
        onNotify('PDF numéroté téléchargé.', 'success');
      } else {
        await onSaveSingleResult(res, action, ' (numéroté)');
        onClose();
      }
    } catch {
      onNotify('Impossible de numéroter les pages de ce PDF.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const wmPreviewText = `${wmText.trim() || 'COPIE CONFIDENTIELLE'}${
    wmIncludeDate ? ` — ${new Date().toLocaleDateString('fr-FR')}` : ''
  }`;

  const tabs: Array<{ id: PdfToolkitTab; label: string; icon: typeof ShieldCheck }> = [
    { id: 'watermark', label: 'Filigrane', icon: ShieldCheck },
    { id: 'compress', label: 'Compresser', icon: Minimize2 },
    { id: 'split', label: 'Découper', icon: Scissors },
    { id: 'numbers', label: 'Numéroter', icon: Hash },
  ];

  const compressionRatio = compressedResult
    ? Math.round((1 - compressedResult.compressedSize / Math.max(1, compressedResult.originalSize)) * 100)
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Outils PDF pour ${docTitle}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-3xl w-full max-h-[90vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
      >
        {/* Header + Tool Tabs */}
        <div className="px-6 pt-4 pb-0 border-b border-[var(--sk-border)] space-y-3">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">Outils PDF · {docTitle}</h2>
              <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                {pageCount} page{pageCount > 1 ? 's' : ''} · {formatBytes(originalBlob.size)} · 100 % local
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 overflow-x-auto">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'border-[var(--sk-accent)] text-[var(--sk-ink)] font-semibold'
                      : 'border-transparent text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* TAB 1: FILIGRANE ANTI-USURPATION */}
          {tab === 'watermark' && (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-6">
              <div className="md:col-span-3 space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold block">Texte du filigrane</label>
                  <input
                    type="text"
                    value={wmText}
                    onChange={(e) => setWmText(e.target.value)}
                    placeholder="Ex. Uniquement pour dossier location"
                    className="w-full h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {WATERMARK_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => setWmText(p.text)}
                        className="px-2.5 py-1 text-[11px] rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold block">Disposition</span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs">
                      <button
                        type="button"
                        onClick={() => setWmMode('tiled')}
                        className={`py-1.5 rounded-md cursor-pointer ${
                          wmMode === 'tiled'
                            ? 'bg-[var(--sk-surface)] font-semibold text-[var(--sk-ink)]'
                            : 'text-[var(--sk-muted)]'
                        }`}
                      >
                        Anti-fraude
                      </button>
                      <button
                        type="button"
                        onClick={() => setWmMode('diagonal')}
                        className={`py-1.5 rounded-md cursor-pointer ${
                          wmMode === 'diagonal'
                            ? 'bg-[var(--sk-surface)] font-semibold text-[var(--sk-ink)]'
                            : 'text-[var(--sk-muted)]'
                        }`}
                      >
                        Diagonale
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <span className="text-xs font-semibold block">Couleur</span>
                    <div className="flex items-center gap-2 h-9">
                      {WATERMARK_COLORS.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setWmColor(c.hex)}
                          title={c.label}
                          aria-label={c.label}
                          style={{ backgroundColor: c.hex }}
                          className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                            wmColor === c.hex
                              ? 'border-[var(--sk-accent)] scale-110'
                              : 'border-transparent'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <label className="space-y-1 text-xs">
                    <span className="flex justify-between font-medium">
                      <span>Opacité</span>
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {Math.round(wmOpacity * 100)}%
                      </span>
                    </span>
                    <input
                      type="range"
                      min={0.1}
                      max={0.55}
                      step={0.05}
                      value={wmOpacity}
                      onChange={(e) => setWmOpacity(Number(e.target.value))}
                      className="w-full accent-[var(--sk-accent)]"
                    />
                  </label>

                  <label className="space-y-1 text-xs">
                    <span className="flex justify-between font-medium">
                      <span>Taille</span>
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {wmFontSize} pt
                      </span>
                    </span>
                    <input
                      type="range"
                      min={14}
                      max={44}
                      step={2}
                      value={wmFontSize}
                      onChange={(e) => setWmFontSize(Number(e.target.value))}
                      className="w-full accent-[var(--sk-accent)]"
                    />
                  </label>
                </div>

                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wmIncludeDate}
                    onChange={(e) => setWmIncludeDate(e.target.checked)}
                    className="accent-[var(--sk-accent)]"
                  />
                  <span>Ajouter automatiquement la date du jour</span>
                </label>
              </div>

              {/* Visual Live Preview */}
              <div className="md:col-span-2 flex flex-col items-center justify-center">
                <div className="w-full max-w-[210px] aspect-[3/4] rounded-lg border border-[var(--sk-border-strong)] bg-white relative overflow-hidden p-4 shadow-xs select-none">
                  {/* Mock document lines */}
                  <div className="space-y-2 opacity-20">
                    <div className="h-2.5 w-2/3 bg-slate-800 rounded" />
                    <div className="h-1.5 w-full bg-slate-500 rounded" />
                    <div className="h-1.5 w-5/6 bg-slate-500 rounded" />
                    <div className="h-1.5 w-full bg-slate-500 rounded" />
                    <div className="h-12 w-full bg-slate-300 rounded mt-3" />
                    <div className="h-1.5 w-4/5 bg-slate-500 rounded" />
                    <div className="h-1.5 w-full bg-slate-500 rounded" />
                  </div>

                  {/* Watermark preview overlay */}
                  {wmMode === 'diagonal' ? (
                    <div className="absolute inset-0 flex items-center justify-center p-2 pointer-events-none">
                      <span
                        style={{
                          color: wmColor,
                          opacity: wmOpacity,
                          fontSize: `${Math.max(8, Math.round(wmFontSize * 0.34))}px`,
                        }}
                        className="font-bold uppercase text-center leading-tight -rotate-[35deg] break-words"
                      >
                        {wmPreviewText}
                      </span>
                    </div>
                  ) : (
                    <div className="absolute -inset-6 flex flex-col justify-around pointer-events-none -rotate-[32deg]">
                      {[0, 1, 2, 3, 4].map((row) => (
                        <div
                          key={row}
                          style={{ color: wmColor, opacity: wmOpacity }}
                          className="text-[7px] font-bold uppercase whitespace-nowrap tracking-wide"
                        >
                          {wmPreviewText} &nbsp;&nbsp; {wmPreviewText}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <span className="text-[11px] text-[var(--sk-muted)] mt-2">
                  Aperçu sur chaque page
                </span>
              </div>
            </div>
          )}

          {/* TAB 2: COMPRESSER / ALLÉGER */}
          {tab === 'compress' && (
            <div className="space-y-4">
              <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                Idéal pour alléger un scan trop volumineux avant de l’envoyer par e-mail ou sur un
                portail administratif (impôts, bailleur, banque). Les pages sont ré-échantillonnées
                en JPEG localement : le texte n’est plus sélectionnable sur la copie allégée.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {(
                  [
                    {
                      id: 'light',
                      title: 'Léger (Pièce jointe)',
                      desc: 'Poids minimal pour scans lourds et formulaires limités à 2 Mo.',
                    },
                    {
                      id: 'balanced',
                      title: 'Équilibré (Recommandé)',
                      desc: 'Bon compromis lisibilité / poids pour la plupart des documents.',
                    },
                    {
                      id: 'high',
                      title: 'Haute qualité',
                      desc: 'Conserve des détails fins tout en nettoyant le surplus.',
                    },
                  ] as Array<{ id: CompressionPreset; title: string; desc: string }>
                ).map((item) => {
                  const active = compressPreset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setCompressPreset(item.id);
                        setCompressedResult(null);
                      }}
                      className={`p-3.5 rounded-xl border text-left space-y-1 transition-colors cursor-pointer ${
                        active
                          ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/50'
                          : 'border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:border-[var(--sk-border-strong)]'
                      }`}
                    >
                      <p className="text-xs font-semibold">{item.title}</p>
                      <p className="text-[11px] text-[var(--sk-muted)] leading-relaxed">
                        {item.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-3 p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50">
                <div className="text-xs space-y-0.5">
                  <p className="font-semibold">
                    Taille actuelle : <span className="font-mono-tabular">{formatBytes(originalBlob.size)}</span>
                  </p>
                  {compressProgress && (
                    <p className="text-[var(--sk-accent)] font-mono-tabular">
                      Compression de la page {compressProgress.current} / {compressProgress.total}…
                    </p>
                  )}
                  {compressedResult && (
                    <p className="text-[var(--sk-ink)] font-mono-tabular">
                      Résultat : <strong>{formatBytes(compressedResult.compressedSize)}</strong>{' '}
                      {compressionRatio > 0 ? (
                        <span className="text-[var(--sk-accent)] font-semibold">
                          (-{compressionRatio} %)
                        </span>
                      ) : (
                        <span className="text-[var(--sk-muted)]">
                          (déjà très léger — document vectoriel compact)
                        </span>
                      )}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunCompress()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 cursor-pointer shrink-0"
                >
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>{busy ? 'Calcul…' : compressedResult ? 'Recalculer' : 'Compresser et mesurer'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 3: DÉCOUPER (SPLIT) */}
          {tab === 'split' && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    { id: 'ranges', label: 'Par plages (ex. 1-3, 4-6)' },
                    { id: 'chunks', label: 'Toutes les X pages' },
                    { id: 'single', label: '1 PDF par page' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSplitMode(m.id)}
                    className={`px-3 py-2.5 text-xs font-medium rounded-lg border text-left cursor-pointer ${
                      splitMode === m.id
                        ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/50 text-[var(--sk-ink)] font-semibold'
                        : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              {splitMode === 'ranges' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold block">
                    Plages de pages à extraire (séparées par des virgules)
                  </label>
                  <input
                    type="text"
                    value={splitRangesRaw}
                    onChange={(e) => setSplitRangesRaw(e.target.value)}
                    placeholder={`Ex. 1-2, 3-${pageCount}`}
                    className="w-full h-9 px-3 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                </div>
              )}

              {splitMode === 'chunks' && (
                <div className="flex items-center gap-3 text-xs">
                  <label htmlFor="marge-chunk-size" className="font-semibold">
                    Nombre de pages par PDF généré :
                  </label>
                  <input
                    id="marge-chunk-size"
                    type="number"
                    min={1}
                    max={Math.max(1, pageCount)}
                    value={chunkSize}
                    onChange={(e) => setChunkSize(Math.max(1, Number(e.target.value) || 1))}
                    className="w-20 h-9 px-2.5 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                </div>
              )}

              {/* Live Split Preview */}
              <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 p-4 space-y-2">
                <p className="text-xs font-semibold">
                  Aperçu du découpage ({splitPlan.length} fichier{splitPlan.length > 1 ? 's' : ''})
                </p>
                {splitPlan.length === 0 ? (
                  <p className="text-xs text-[var(--sk-muted)]">
                    Saisissez une plage valide entre 1 et {pageCount}.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                    {splitPlan.map((part, idx) => (
                      <span
                        key={`${part.label}-${idx}`}
                        className="px-2.5 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[11px] font-mono-tabular"
                      >
                        #{idx + 1} · {part.label} ({part.pageIndices.length} p.)
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: NUMÉROTER LES PAGES */}
          {tab === 'numbers' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="space-y-1.5 text-xs">
                <span className="font-semibold block">Position sur la page</span>
                <select
                  value={numPosition}
                  onChange={(e) =>
                    setNumPosition(e.target.value as PageNumberOptions['position'])
                  }
                  className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
                >
                  <option value="bottom-right">Bas droite (standard)</option>
                  <option value="bottom-center">Bas centré</option>
                  <option value="bottom-left">Bas gauche</option>
                  <option value="top-right">Haut droite</option>
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-semibold block">Format d’affichage</span>
                <select
                  value={numFormat}
                  onChange={(e) => setNumFormat(e.target.value as PageNumberOptions['format'])}
                  className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
                >
                  <option value="n-of-total">1 / {pageCount}</option>
                  <option value="page-n">Page 1</option>
                  <option value="n-only">1 (chiffre seul)</option>
                </select>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="font-semibold block">
                  Commencer la numérotation à la page
                </span>
                <input
                  type="number"
                  min={1}
                  max={pageCount}
                  value={numStartFrom}
                  onChange={(e) =>
                    setNumStartFrom(
                      Math.min(pageCount, Math.max(1, Number(e.target.value) || 1)),
                    )
                  }
                  className="w-full h-9 px-3 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
                />
                <span className="text-[11px] text-[var(--sk-muted)] block">
                  Choisissez 2 pour ne pas numéroter la page de couverture.
                </span>
              </label>

              <label className="space-y-1.5 text-xs">
                <span className="flex justify-between font-semibold">
                  <span>Taille du texte</span>
                  <span className="font-mono-tabular text-[var(--sk-muted)]">
                    {numFontSize} pt
                  </span>
                </span>
                <input
                  type="range"
                  min={9}
                  max={16}
                  step={1}
                  value={numFontSize}
                  onChange={(e) => setNumFontSize(Number(e.target.value))}
                  className="w-full accent-[var(--sk-accent)] mt-2"
                />
              </label>
            </div>
          )}
        </div>

        {/* Footer Action Row */}
        <div className="px-6 py-4 border-t border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs text-[var(--sk-muted)]">
            Votre document d’origine reste intact si vous enregistrez en copie.
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {tab === 'watermark' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunWatermark('download')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunWatermark('replace')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Remplacer</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunWatermark('copy')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  <span>Enregistrer en copie</span>
                </button>
              </>
            )}

            {tab === 'compress' && compressedResult && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    triggerBlobDownload(compressedResult.blob, `${cleanBaseName}-allege.pdf`);
                    onNotify('PDF allégé téléchargé.', 'success');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Télécharger</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    await onSaveSingleResult(
                      { blob: compressedResult.blob, pageCount: compressedResult.pageCount },
                      'copy',
                      ' (allégé)',
                    );
                    onClose();
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  <span>Enregistrer la copie allégée</span>
                </button>
              </>
            )}

            {tab === 'split' && (
              <>
                <button
                  type="button"
                  disabled={busy || splitPlan.length === 0}
                  onClick={() => void handleRunSplit('zip')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer"
                >
                  <Archive className="w-3.5 h-3.5" />
                  <span>Télécharger en ZIP</span>
                </button>
                <button
                  type="button"
                  disabled={busy || splitPlan.length === 0}
                  onClick={() => void handleRunSplit('library')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  <span>Ajouter ({splitPlan.length}) à la bibliothèque</span>
                </button>
              </>
            )}

            {tab === 'numbers' && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunNumbering('download')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Télécharger</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunNumbering('replace')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Remplacer</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleRunNumbering('copy')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-40 cursor-pointer"
                >
                  <CopyPlus className="w-3.5 h-3.5" />
                  <span>Enregistrer en copie</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
