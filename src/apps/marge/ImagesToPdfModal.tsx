import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  FilePlus2,
  Images,
  RotateCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatBytes } from '../../core/storage';
import { imagesToPdfBlob, type ImagesToPdfOptions } from './pdfEngine';

interface ImagesToPdfModalProps {
  open: boolean;
  onClose: () => void;
  onCreatedPdf: (blob: Blob, title: string) => Promise<void>;
}

interface QueuedImage {
  id: string;
  file: File;
  previewUrl: string;
  rotation: number;
}

export function ImagesToPdfModal({
  open,
  onClose,
  onCreatedPdf,
}: ImagesToPdfModalProps) {
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [title, setTitle] = useState('Scans & Photos');
  const [pageFormat, setPageFormat] = useState<ImagesToPdfOptions['pageFormat']>('a4-portrait');
  const [margin, setMargin] = useState<ImagesToPdfOptions['margin']>('normal');
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragHover, setDragHover] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) {
      setItems((prev) => {
        prev.forEach((item) => URL.revokeObjectURL(item.previewUrl));
        return [];
      });
      setError(null);
      setTitle('Scans & Photos');
    }
  }, [open]);

  if (!open) return null;

  const addFiles = (fileList: FileList | File[]) => {
    const valid = Array.from(fileList).filter(
      (f) =>
        f.type.startsWith('image/') ||
        /\.(png|jpe?g|webp|bmp|gif)$/i.test(f.name),
    );
    if (valid.length === 0) {
      setError('Sélectionnez des images au format JPG, PNG ou WebP.');
      return;
    }
    setError(null);
    const next: QueuedImage[] = valid.map((file, idx) => ({
      id: `img-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      file,
      previewUrl: URL.createObjectURL(file),
      rotation: 0,
    }));
    setItems((prev) => {
      if (prev.length === 0 && valid.length === 1) {
        setTitle(valid[0].name.replace(/\.[^.]+$/, ''));
      }
      return [...prev, ...next];
    });
  };

  const moveItem = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const rotateItem = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, rotation: (item.rotation + 90) % 360 } : item,
      ),
    );
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleBuild = async () => {
    if (items.length === 0) return;
    setBuilding(true);
    setError(null);
    try {
      const result = await imagesToPdfBlob(
        items.map((item) => ({ file: item.file, rotation: item.rotation })),
        { pageFormat, margin },
      );
      await onCreatedPdf(result.blob, title.trim() || 'Scans & Photos');
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de créer le PDF à partir de ces images.',
      );
    } finally {
      setBuilding(false);
    }
  };

  const totalSize = items.reduce((acc, i) => acc + i.file.size, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Créer un PDF depuis des photos ou scans"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault();
            setDragHover(true);
          }
        }}
        onDragLeave={() => setDragHover(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragHover(false);
          if (e.dataTransfer.files.length > 0) {
            addFiles(e.dataTransfer.files);
          }
        }}
        className="max-w-4xl w-full max-h-[90vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
      >
        <div className="px-6 h-14 border-b border-[var(--sk-border)] flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <Images className="w-4 h-4 text-[var(--sk-accent)] shrink-0" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate">Photos &amp; Scans → PDF</h2>
              <p className="text-xs text-[var(--sk-muted)]">
                Assemblez vos photos (factures, pièces d’identité, documents) en un seul PDF local.
              </p>
            </div>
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

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              addFiles(e.target.files);
            }
            e.target.value = '';
          }}
        />

        <div className="flex-1 overflow-y-auto p-6 space-y-5 bg-[var(--sk-bg)]/45">
          {/* Options Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)]">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-muted)]">Nom du PDF</span>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex. Justificatifs-location"
                className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
              />
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-muted)]">Format des pages</span>
              <select
                value={pageFormat}
                onChange={(e) =>
                  setPageFormat(e.target.value as ImagesToPdfOptions['pageFormat'])
                }
                className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
              >
                <option value="a4-portrait">A4 Portrait (standard)</option>
                <option value="a4-landscape">A4 Paysage</option>
                <option value="fit">Adapté à chaque photo</option>
              </select>
            </label>

            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-muted)]">Marges blanches</span>
              <select
                value={margin}
                onChange={(e) => setMargin(e.target.value as ImagesToPdfOptions['margin'])}
                className="w-full h-9 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs"
              >
                <option value="none">Aucune (plein bord)</option>
                <option value="normal">Normales (recommandé)</option>
                <option value="large">Larges</option>
              </select>
            </label>
          </div>

          {error && (
            <div className="px-3.5 py-2.5 rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Dropzone or Grid */}
          {items.length === 0 ? (
            <div
              className={`rounded-xl border-2 border-dashed p-10 text-center space-y-4 transition-colors ${
                dragHover
                  ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/40'
                  : 'border-[var(--sk-border-strong)] bg-[var(--sk-surface)]'
              }`}
            >
              <div className="w-11 h-11 rounded-xl bg-[var(--sk-surface-muted)] mx-auto flex items-center justify-center text-[var(--sk-muted)]">
                <Upload className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold">Glissez vos photos ou scans ici</p>
                <p className="text-xs text-[var(--sk-muted)]">
                  JPG, PNG, WebP — vous pourrez réordonner et pivoter chaque page avant création.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Choisir des images</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--sk-muted)] font-mono-tabular">
                  {items.length} image{items.length > 1 ? 's' : ''} · {formatBytes(totalSize)}
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] font-medium cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>Ajouter d’autres images</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3.5">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-2.5 flex flex-col gap-2"
                  >
                    <div className="relative aspect-[3/4] rounded-lg bg-[var(--sk-surface-muted)] flex items-center justify-center overflow-hidden p-2">
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        style={{ transform: `rotate(${item.rotation}deg)` }}
                        className="max-w-full max-h-full object-contain transition-transform"
                      />
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[var(--sk-surface)]/90 border border-[var(--sk-border)] text-[10px] font-mono-tabular font-semibold">
                        p.{idx + 1}
                      </span>
                    </div>

                    <p className="text-[11px] truncate text-[var(--sk-muted)]" title={item.file.name}>
                      {item.file.name}
                    </p>

                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => moveItem(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Déplacer avant"
                          className="w-7 h-7 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, 1)}
                          disabled={idx === items.length - 1}
                          aria-label="Déplacer après"
                          className="w-7 h-7 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => rotateItem(item.id)}
                          aria-label="Pivoter 90°"
                          title="Pivoter 90°"
                          className="w-7 h-7 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          aria-label="Retirer"
                          title="Retirer"
                          className="w-7 h-7 rounded flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--sk-border)] flex items-center justify-between gap-3">
          <span className="text-xs text-[var(--sk-muted)]">
            Traitement 100 % local — aucune photo ne quitte votre appareil.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              disabled={items.length === 0 || building}
              onClick={() => void handleBuild()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-40 cursor-pointer"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>{building ? 'Création du PDF…' : `Créer le PDF (${items.length} p.)`}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
