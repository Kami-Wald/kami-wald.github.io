import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CopyPlus,
  FileOutput,
  FilePlus,
  RotateCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {
  disposePdf,
  loadPdfFromBlob,
  rebuildPdfFromDescriptors,
  renderPageThumbnailDataUrl,
  type LoadedPdf,
} from './pdfEngine';
import type { PageDescriptor } from './types';

interface PageOrganizerModalProps {
  open: boolean;
  pdf: LoadedPdf | null;
  originalBlob: Blob | null;
  docTitle: string;
  onClose: () => void;
  onSaveResult: (
    result: { blob: Blob; pageCount: number },
    mode: 'copy' | 'replace' | 'extract',
  ) => Promise<void>;
}

interface ThumbEntry extends PageDescriptor {
  thumbUrl: string;
}

export function PageOrganizerModal({
  open,
  pdf,
  originalBlob,
  docTitle,
  onClose,
  onSaveResult,
}: PageOrganizerModalProps) {
  const [pages, setPages] = useState<ThumbEntry[]>([]);
  const [insertedBlobs, setInsertedBlobs] = useState<Blob[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const insertInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open || !pdf) return;
    let cancelled = false;
    setLoading(true);
    setInsertedBlobs([]);
    setSelectedIds([]);

    void (async () => {
      const entries: ThumbEntry[] = [];
      for (let i = 0; i < pdf.numPages; i += 1) {
        if (cancelled) return;
        const thumbUrl = await renderPageThumbnailDataUrl(pdf, i + 1, 180);
        entries.push({
          id: `orig-${i}`,
          source: 'original',
          sourcePageIndex: i,
          rotation: 0,
          thumbUrl,
        });
      }
      if (!cancelled) {
        setPages(entries);
        setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, pdf]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !originalBlob) return null;

  const movePage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= pages.length) return;
    setPages((prev) => {
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const rotatePage = (id: string) => {
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: (p.rotation + 90) % 360 } : p)),
    );
  };

  const removePage = (id: string) => {
    if (pages.length <= 1) return;
    setPages((prev) => prev.filter((p) => p.id !== id));
    setSelectedIds((prev) => prev.filter((x) => x !== id));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleInsertPdf = async (file: File | undefined) => {
    if (!file) return;
    setLoading(true);
    try {
      const insertedPdf = await loadPdfFromBlob(file);
      const insertedIdx = insertedBlobs.length;
      const newEntries: ThumbEntry[] = [];
      for (let i = 0; i < insertedPdf.numPages; i += 1) {
        const thumbUrl = await renderPageThumbnailDataUrl(insertedPdf, i + 1, 180);
        newEntries.push({
          id: `ins-${insertedIdx}-${i}-${Date.now()}`,
          source: 'inserted',
          insertedIndex: insertedIdx,
          sourcePageIndex: i,
          rotation: 0,
          thumbUrl,
        });
      }
      await disposePdf(insertedPdf);
      setInsertedBlobs((prev) => [...prev, file]);
      setPages((prev) => [...prev, ...newEntries]);
    } finally {
      setLoading(false);
    }
  };

  const handleApply = async (mode: 'copy' | 'replace' | 'extract') => {
    const descriptors =
      mode === 'extract'
        ? pages.filter((p) => selectedIds.includes(p.id))
        : pages;
    if (descriptors.length === 0) return;

    setSaving(true);
    try {
      const rebuilt = await rebuildPdfFromDescriptors(
        originalBlob,
        insertedBlobs,
        descriptors,
      );
      await onSaveResult(rebuilt, mode);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Organiser les pages de ${docTitle}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-5xl w-full max-h-[90vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
      >
        <div className="px-6 h-14 border-b border-[var(--sk-border)] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold truncate">
              Organiser les pages · {docTitle}
            </h2>
            <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
              {pages.length} page{pages.length > 1 ? 's' : ''}
              {selectedIds.length > 0 ? ` · ${selectedIds.length} sélectionnée(s)` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => insertInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5" />
              <span>Insérer un PDF</span>
            </button>
            <input
              ref={insertInputRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => {
                void handleInsertPdf(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Fermer"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 bg-[var(--sk-bg)]/50">
          {loading ? (
            <div className="py-16 text-center text-xs text-[var(--sk-muted)]">
              Préparation des vignettes de pages…
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {pages.map((entry, idx) => {
                const selected = selectedIds.includes(entry.id);
                return (
                  <div
                    key={entry.id}
                    className={`rounded-xl border bg-[var(--sk-surface)] p-2.5 flex flex-col gap-2 transition-colors ${
                      selected ? 'border-[var(--sk-accent)]' : 'border-[var(--sk-border)]'
                    }`}
                  >
                    <div className="relative aspect-[3/4] bg-[var(--sk-surface-muted)] rounded-lg flex items-center justify-center overflow-hidden p-2">
                      <img
                        src={entry.thumbUrl}
                        alt={`Page ${idx + 1}`}
                        style={{ transform: `rotate(${entry.rotation}deg)` }}
                        className="max-w-full max-h-full object-contain bg-white shadow-xs transition-transform"
                      />
                      <button
                        type="button"
                        onClick={() => toggleSelect(entry.id)}
                        aria-label={`Sélectionner la page ${idx + 1}`}
                        className={`absolute top-2 left-2 w-6 h-6 rounded-md border flex items-center justify-center cursor-pointer ${
                          selected
                            ? 'bg-[var(--sk-accent)] border-[var(--sk-accent)] text-[var(--sk-accent-ink)]'
                            : 'bg-[var(--sk-surface)]/90 border-[var(--sk-border-strong)] text-transparent'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-[var(--sk-surface)]/90 border border-[var(--sk-border)] text-[10px] font-mono-tabular font-semibold">
                        {idx + 1}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => movePage(idx, -1)}
                          disabled={idx === 0}
                          title="Déplacer avant"
                          aria-label="Déplacer avant"
                          className="w-7 h-7 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowLeft className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePage(idx, 1)}
                          disabled={idx === pages.length - 1}
                          title="Déplacer après"
                          aria-label="Déplacer après"
                          className="w-7 h-7 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => rotatePage(entry.id)}
                          title="Pivoter 90°"
                          aria-label="Pivoter 90°"
                          className="w-7 h-7 rounded flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removePage(entry.id)}
                          disabled={pages.length <= 1}
                          title="Retirer cette page"
                          aria-label="Retirer cette page"
                          className="w-7 h-7 rounded flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-[var(--sk-muted)]">
            L’original reste protégé si vous choisissez « Enregistrer en copie ».
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleApply('extract')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-50 cursor-pointer"
              >
                <FileOutput className="w-3.5 h-3.5" />
                <span>Extraire ({selectedIds.length}) en nouveau PDF</span>
              </button>
            )}

            <button
              type="button"
              disabled={saving || pages.length === 0}
              onClick={() => void handleApply('replace')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Remplacer ce PDF</span>
            </button>

            <button
              type="button"
              disabled={saving || pages.length === 0}
              onClick={() => void handleApply('copy')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              <CopyPlus className="w-3.5 h-3.5" />
              <span>Enregistrer en copie</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
