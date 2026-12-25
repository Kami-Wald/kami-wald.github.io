import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  ShieldCheck,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { triggerBlobDownload } from './engines';
import { formatBytes, type QueueItem } from './types';

interface CompareModalProps {
  item: QueueItem;
  initialTab?: 'compare' | 'metadata' | 'text';
  stripMetadataEnabled: boolean;
  onClose: () => void;
}

const GROUP_LABELS: Record<string, string> = {
  ai: 'Provenance / IA',
  gps: 'Localisation GPS',
  camera: 'Appareil photo',
  author: 'Auteur & identité',
  software: 'Logiciel',
  other: 'Information',
};

export function CompareModal({
  item,
  initialTab = 'compare',
  stripMetadataEnabled,
  onClose,
}: CompareModalProps) {
  const canCompareVisual = Boolean(
    item.category === 'image' && item.output?.previewUrl && item.output.mimeType.startsWith('image/'),
  );
  const hasTextPreview = Boolean(item.output?.textPreview);

  const defaultTab =
    initialTab === 'compare' && !canCompareVisual
      ? hasTextPreview
        ? 'text'
        : 'metadata'
      : initialTab;

  const [activeTab, setActiveTab] = useState<'compare' | 'metadata' | 'text'>(defaultTab);
  const [splitPct, setSplitPct] = useState(50);
  const [originalFullUrl, setOriginalFullUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (item.category !== 'image') return;
    const url = URL.createObjectURL(item.file);
    setOriginalFullUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [item.file, item.category]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const savedBytes = item.output ? item.originalSize - item.output.size : 0;
  const savedPct =
    item.output && item.originalSize > 0
      ? Math.round((savedBytes / item.originalSize) * 100)
      : 0;

  const handleCopyText = async () => {
    if (!item.output?.textPreview) return;
    try {
      const fullText = await item.output.blob.text();
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Inspection de ${item.originalName}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-4 border-b border-[var(--sk-border)]">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[var(--sk-ink)] truncate">
              {item.originalName}
            </h2>
            <p className="text-xs text-[var(--sk-muted)] font-mono-tabular mt-0.5 flex flex-wrap items-center gap-x-2">
              <span>{item.detectedFormat}</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(item.originalSize)}</span>
              {item.dimensions && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {item.dimensions.width} × {item.dimensions.height} px
                  </span>
                </>
              )}
              {item.output && (
                <>
                  <span aria-hidden="true">→</span>
                  <span className="font-semibold text-[var(--sk-ink)]">
                    {formatBytes(item.output.size)}
                  </span>
                  {item.output.dimensions && (
                    <span>
                      ({item.output.dimensions.width} × {item.output.dimensions.height} px)
                    </span>
                  )}
                  <span
                    className={
                      savedBytes >= 0
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : 'text-amber-700 dark:text-amber-400'
                    }
                  >
                    {savedBytes >= 0 ? `−${savedPct} %` : `+${Math.abs(savedPct)} %`}
                  </span>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {item.output && (
              <button
                type="button"
                onClick={() => triggerBlobDownload(item.output!.blob, item.output!.filename)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Télécharger
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer l’inspection"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Segmented tabs */}
        <div className="px-5 py-2.5 border-b border-[var(--sk-border)] flex items-center justify-between gap-4 bg-[var(--sk-bg)]/50">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--sk-surface-muted)]">
            {canCompareVisual && (
              <button
                type="button"
                onClick={() => setActiveTab('compare')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'compare'
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                Avant / Après
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('metadata')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'metadata'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              Métadonnées ({item.metadata.entries.length})
            </button>
            {hasTextPreview && (
              <button
                type="button"
                onClick={() => setActiveTab('text')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'text'
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                Aperçu texte
              </button>
            )}
          </div>

          {activeTab === 'compare' && canCompareVisual && (
            <div className="flex items-center gap-3 text-xs text-[var(--sk-muted)]">
              <span>Original</span>
              <input
                type="range"
                min={0}
                max={100}
                value={splitPct}
                onChange={(e) => setSplitPct(Number(e.target.value))}
                aria-label="Curseur de comparaison avant et après"
                className="w-28 accent-[#2B7A57] cursor-pointer"
              />
              <span>Converti</span>
            </div>
          )}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'compare' && canCompareVisual && item.output?.previewUrl && (
            <div className="space-y-3">
              <div className="relative w-full h-[52vh] min-h-[300px] rounded-lg overflow-hidden border border-[var(--sk-border)] bg-[var(--sk-bg)] select-none flex items-center justify-center">
                {/* After (full background) */}
                <img
                  src={item.output.previewUrl}
                  alt="Version convertie"
                  className="max-w-full max-h-full object-contain pointer-events-none"
                />

                {/* Before (clipped overlay) */}
                {originalFullUrl && (
                  <div
                    className="absolute inset-0 flex items-center justify-center pointer-events-none"
                    style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
                  >
                    <img
                      src={originalFullUrl}
                      alt="Version originale"
                      className="max-w-full max-h-full object-contain"
                    />
                  </div>
                )}

                {/* Vertical divider line */}
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_0_1px_rgba(0,0,0,0.35)] pointer-events-none"
                  style={{ left: `${splitPct}%` }}
                />

                {/* Interactive range overlay */}
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={splitPct}
                  onChange={(e) => setSplitPct(Number(e.target.value))}
                  aria-label="Glisser pour comparer original et converti"
                  className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                />

                {/* Quiet corner labels */}
                <span className="absolute top-3 left-3 px-2 py-1 rounded text-[11px] font-medium bg-black/65 text-white pointer-events-none font-mono-tabular">
                  Original · {formatBytes(item.originalSize)}
                </span>
                <span className="absolute top-3 right-3 px-2 py-1 rounded text-[11px] font-medium bg-black/65 text-white pointer-events-none font-mono-tabular">
                  Converti · {formatBytes(item.output.size)}
                </span>
              </div>

              <p className="text-xs text-[var(--sk-muted)] flex items-center gap-2">
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>
                  Glissez sur l’image pour comparer la finesse des détails avant et après traitement.
                </span>
              </p>
            </div>
          )}

          {activeTab === 'metadata' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[var(--sk-border)]">
                <div>
                  <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                    {item.metadata.entries.length === 0
                      ? 'Aucune métadonnée d’en-tête détectée'
                      : `${item.metadata.entries.length} métadonnée${item.metadata.entries.length > 1 ? 's' : ''} repérée${item.metadata.entries.length > 1 ? 's' : ''} dans le fichier d’origine`}
                  </h3>
                  <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                    {item.output
                      ? item.output.strippedCount > 0
                        ? `Toutes les métadonnées d’en-tête ci-dessous ont été retirées lors de la conversion.`
                        : 'Fichier converti proprement sans ajout d’en-têtes superflus.'
                      : stripMetadataEnabled
                        ? 'Le nettoyage des métadonnées est actif : ces champs seront retirés à la conversion.'
                        : 'Activez « Nettoyer les métadonnées » dans les réglages pour les supprimer.'}
                  </p>
                </div>
              </div>

              {item.metadata.entries.length > 0 ? (
                <div className="divide-y divide-[var(--sk-border)] border border-[var(--sk-border)] rounded-lg overflow-hidden">
                  {item.metadata.entries.map((entry, idx) => (
                    <div
                      key={`${entry.label}-${idx}`}
                      className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 text-xs bg-[var(--sk-surface)]"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`font-medium shrink-0 ${
                            entry.group === 'ai' || entry.group === 'gps'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-[var(--sk-muted)]'
                          }`}
                        >
                          {GROUP_LABELS[entry.group] ?? 'Info'}
                        </span>
                        <span aria-hidden="true" className="text-[var(--sk-border-strong)]">
                          /
                        </span>
                        <span className="font-medium text-[var(--sk-ink)] truncate">
                          {entry.label}
                        </span>
                      </div>
                      <span className="font-mono-tabular text-[var(--sk-muted)] break-all sm:text-right max-w-md">
                        {entry.value}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[var(--sk-muted)] py-4">
                  Aucun champ EXIF, GPS, XMP, auteur PDF, prompt PNG ni certificat C2PA n’a été trouvé dans l’en-tête de ce fichier.
                </p>
              )}

              <p className="text-xs text-[var(--sk-muted)] leading-relaxed pt-2 border-t border-[var(--sk-border)]">
                Transparence technique : Presse ré-encode les pixels ou réécrit l’en-tête PDF, ce qui supprime intégralement les métadonnées déclaratives (EXIF, GPS, appareil, auteur, prompts PNG, XMP et certificats C2PA). Les tatouages invisibles éventuellement noyés dans les pixels eux-mêmes (comme SynthID) ne sont pas des métadonnées d’en-tête et ne peuvent pas être détectés ni retirés par un simple nettoyage d’en-têtes.
              </p>
            </div>
          )}

          {activeTab === 'text' && hasTextPreview && item.output && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs text-[var(--sk-muted)]">
                  Aperçu du résultat généré ({item.output.filename})
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyText()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] text-xs font-medium text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-[#2B7A57]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copié' : 'Copier tout'}
                </button>
              </div>
              <pre className="p-4 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs font-mono text-[var(--sk-ink)] whitespace-pre-wrap break-words max-h-[48vh] overflow-y-auto leading-relaxed">
                {item.output.textPreview}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
