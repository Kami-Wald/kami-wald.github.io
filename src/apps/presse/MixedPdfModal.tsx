import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileImage,
  FileText,
  Loader2,
  Plus,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { assembleMixedPdfBundle, triggerBlobDownload } from './engines';
import { detectMagicFormat } from './magicAndMeta';
import { formatBytes, type ConversionOptions, type QueueItem } from './types';

interface MixedEntry {
  id: string;
  file: File;
  category: 'pdf' | 'image';
  detectedExt: string;
  previewUrl?: string;
  pageCount?: number;
}

interface MixedPdfModalProps {
  initialQueueItems: QueueItem[];
  baseOptions: ConversionOptions;
  onClose: () => void;
  onSendToMarge: (file: File) => void;
  notify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function MixedPdfModal({
  initialQueueItems,
  baseOptions,
  onClose,
  onSendToMarge,
  notify,
}: MixedPdfModalProps) {
  const [entries, setEntries] = useState<MixedEntry[]>(() =>
    initialQueueItems
      .filter((q) => q.category === 'pdf' || q.category === 'image')
      .map((q) => ({
        id: q.id,
        file: q.file,
        category: q.category as 'pdf' | 'image',
        detectedExt: q.detectedExt,
        previewUrl: q.previewUrl,
        pageCount: q.pageCount,
      })),
  );
  const [outputName, setOutputName] = useState('dossier-complet');
  const [compressUnder2Mb, setCompressUnder2Mb] = useState(true);
  const [applyWatermark, setApplyWatermark] = useState(baseOptions.watermarkEnabled);
  const [watermarkText, setWatermarkText] = useState(baseOptions.watermarkText);
  const [stripMetadata, setStripMetadata] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [resultBlob, setResultBlob] = useState<{ blob: Blob; filename: string; pageCount: number } | null>(null);

  const addRef = useRef<HTMLInputElement>(null);

  const handleAddFiles = async (files: File[]) => {
    const added: MixedEntry[] = [];
    for (const file of files) {
      const det = await detectMagicFormat(file);
      if (det.category !== 'pdf' && det.category !== 'image') continue;
      added.push({
        id: `mix-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        category: det.category,
        detectedExt: det.ext,
      });
    }
    if (added.length > 0) {
      setEntries((prev) => [...prev, ...added]);
      setResultBlob(null);
    } else {
      notify('Seuls les fichiers PDF et images peuvent être assemblés dans un dossier PDF.', 'info');
    }
  };

  const move = (idx: number, delta: -1 | 1) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= entries.length) return;
    setEntries((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
    setResultBlob(null);
  };

  const handleAssemble = async () => {
    if (entries.length === 0 || busy) return;
    setBusy(true);
    setProgress({ pct: 5, label: 'Préparation du dossier…' });
    try {
      const { blob, pageCount } = await assembleMixedPdfBundle(
        entries.map((e) => ({ file: e.file, category: e.category, detectedExt: e.detectedExt })),
        {
          compressUnder2Mb,
          applyWatermark,
          watermarkOptions: { ...baseOptions, watermarkText, watermarkEnabled: applyWatermark },
          stripMetadata,
        },
        (pct, label) => setProgress({ pct, label }),
      );
      const safeStem = (outputName.trim() || 'dossier-complet').replace(/\.pdf$/i, '');
      const filename = `${safeStem}.pdf`;
      setResultBlob({ blob, filename, pageCount });
      triggerBlobDownload(blob, filename);
      notify(
        `Dossier « ${filename} » généré (${pageCount} page${pageCount > 1 ? 's' : ''}, ${formatBytes(blob.size)}).`,
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Impossible d’assembler ce dossier PDF.',
        'error',
      );
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Assembler un dossier mixte en un seul PDF"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[88vh] flex flex-col rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--sk-border)] flex items-center justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
              Assembler un dossier mixte (PDF + images)
            </h2>
            <p className="text-xs text-[var(--sk-muted)] mt-0.5">
              Ordonnez vos justificatifs PDF et photos pour produire un unique PDF prêt à envoyer.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Ordered list */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[var(--sk-ink)]">
                Ordre des pièces ({entries.length})
              </span>
              <input
                ref={addRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.heic,.heif"
                className="hidden"
                onChange={(e) => {
                  const picked = Array.from(e.target.files ?? []);
                  if (picked.length > 0) void handleAddFiles(picked);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => addRef.current?.click()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#2B7A57] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Ajouter des pièces
              </button>
            </div>

            {entries.length === 0 ? (
              <p className="text-xs text-[var(--sk-muted)] py-6 text-center border border-dashed border-[var(--sk-border)] rounded-lg">
                Ajoutez des PDF ou photos (JPEG, PNG, WebP, HEIC) pour composer votre dossier.
              </p>
            ) : (
              <div className="rounded-lg border border-[var(--sk-border)] divide-y divide-[var(--sk-border)] overflow-hidden">
                {entries.map((entry, idx) => (
                  <div
                    key={entry.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 bg-[var(--sk-bg)]/40 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="font-mono-tabular text-[11px] text-[var(--sk-muted)] w-5 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      {entry.category === 'pdf' ? (
                        <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                      ) : (
                        <FileImage className="w-4 h-4 text-[#2B7A57] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--sk-ink)] truncate">
                          {entry.file.name}
                        </p>
                        <p className="text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                          {entry.category === 'pdf' ? 'PDF' : 'Image'} · {formatBytes(entry.file.size)}
                          {entry.pageCount ? ` · ${entry.pageCount} p.` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => move(idx, -1)}
                        disabled={idx === 0}
                        aria-label="Monter"
                        className="p-1 rounded text-[var(--sk-muted)] hover:text-[var(--sk-ink)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(idx, 1)}
                        disabled={idx === entries.length - 1}
                        aria-label="Descendre"
                        className="p-1 rounded text-[var(--sk-muted)] hover:text-[var(--sk-ink)] disabled:opacity-30 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEntries((prev) => prev.filter((e) => e.id !== entry.id));
                          setResultBlob(null);
                        }}
                        aria-label="Retirer"
                        className="p-1 rounded text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Options */}
          <div className="space-y-3 pt-2 border-t border-[var(--sk-border)]">
            <label className="block space-y-1">
              <span className="text-[11px] font-medium text-[var(--sk-muted)]">
                Nom du PDF final
              </span>
              <div className="flex items-center max-w-sm">
                <input
                  type="text"
                  value={outputName}
                  onChange={(e) => setOutputName(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs rounded-l-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                />
                <span className="px-2.5 py-1.5 text-xs font-mono text-[var(--sk-muted)] border border-l-0 border-[var(--sk-border)] rounded-r-lg bg-[var(--sk-surface-muted)]">
                  .pdf
                </span>
              </div>
            </label>

            <div className="space-y-2 text-xs">
              <label className="flex items-center gap-2 text-[var(--sk-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={compressUnder2Mb}
                  onChange={(e) => setCompressUnder2Mb(e.target.checked)}
                  className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                />
                Compresser automatiquement sous 2 Mo (portails administratifs)
              </label>

              <label className="flex items-center gap-2 text-[var(--sk-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={stripMetadata}
                  onChange={(e) => setStripMetadata(e.target.checked)}
                  className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                />
                Supprimer les métadonnées (auteur, EXIF, GPS)
              </label>

              <label className="flex items-center gap-2 text-[var(--sk-ink)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={applyWatermark}
                  onChange={(e) => setApplyWatermark(e.target.checked)}
                  className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                />
                Apposer un filigrane de sécurité sur chaque page
              </label>

              {applyWatermark && (
                <input
                  type="text"
                  value={watermarkText}
                  onChange={(e) => setWatermarkText(e.target.value)}
                  placeholder="ex. COPIE DESTINÉE UNIQUEMENT AU DOSSIER LOCATIF"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                />
              )}
            </div>
          </div>

          {progress && (
            <div className="space-y-1.5">
              <div className="h-1.5 rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
                <div
                  className="h-full bg-[#2B7A57] transition-all duration-150"
                  style={{ width: `${Math.max(8, progress.pct)}%` }}
                />
              </div>
              <p className="text-xs text-[var(--sk-muted)]">{progress.label}</p>
            </div>
          )}

          {resultBlob && (
            <div className="rounded-lg border border-[#2B7A57]/40 bg-[#2B7A57]/6 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="font-mono-tabular text-[var(--sk-ink)]">
                <span className="font-semibold">{resultBlob.filename}</span> · {resultBlob.pageCount}{' '}
                page{resultBlob.pageCount > 1 ? 's' : ''} · {formatBytes(resultBlob.blob.size)}
              </div>
              <button
                type="button"
                onClick={() => {
                  onSendToMarge(
                    new File([resultBlob.blob], resultBlob.filename, { type: 'application/pdf' }),
                  );
                  onClose();
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2B7A57] hover:underline cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                Ouvrir dans Marge
              </button>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--sk-border)] flex items-center justify-end gap-2 bg-[var(--sk-bg)]/40">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 rounded-lg text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            Fermer
          </button>
          <button
            type="button"
            onClick={() => void handleAssemble()}
            disabled={entries.length === 0 || busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            {busy ? 'Assemblage…' : 'Générer et télécharger le PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
