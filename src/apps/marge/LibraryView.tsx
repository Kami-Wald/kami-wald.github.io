import { useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  Images,
  Layers,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatBytes } from '../../core/storage';
import type { MargeDocument, MargeFolder } from './types';

interface LibraryViewProps {
  documents: MargeDocument[];
  folders: MargeFolder[];
  activeFolderId: string | 'all' | 'unfiled';
  onSelectFolder: (folderId: string | 'all' | 'unfiled') => void;
  onCreateFolder: (name: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  onImportFiles: (files: FileList | File[]) => Promise<void>;
  onOpenImagesToPdf: () => void;
  onCreateDemoPdf: () => Promise<void>;
  onOpenDocument: (doc: MargeDocument) => void;
  onRenameDocument: (doc: MargeDocument, nextTitle: string) => Promise<void>;
  onMoveDocument: (doc: MargeDocument, folderId: string | null) => Promise<void>;
  onDuplicateDocument: (doc: MargeDocument) => Promise<void>;
  onDeleteDocument: (doc: MargeDocument) => Promise<void>;
  onMergeDocuments: (docs: MargeDocument[]) => Promise<void>;
  busy: boolean;
}

type SortKey = 'recent' | 'name' | 'size';

export function LibraryView({
  documents,
  folders,
  activeFolderId,
  onSelectFolder,
  onCreateFolder,
  onDeleteFolder,
  onImportFiles,
  onOpenImagesToPdf,
  onCreateDemoPdf,
  onOpenDocument,
  onRenameDocument,
  onMoveDocument,
  onDuplicateDocument,
  onDeleteDocument,
  onMergeDocuments,
  busy,
}: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [folderDraft, setFolderDraft] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [dragHover, setDragHover] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const filteredDocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = documents.filter((doc) => {
      if (activeFolderId === 'unfiled' && doc.folderId !== null) return false;
      if (activeFolderId !== 'all' && activeFolderId !== 'unfiled' && doc.folderId !== activeFolderId) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.readingNote.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title, 'fr');
      if (sortBy === 'size') return b.size - a.size;
      return b.updatedAt - a.updatedAt;
    });
  }, [documents, activeFolderId, query, sortBy]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleMerge = async () => {
    const selectedDocs = selectedIds
      .map((id) => documents.find((d) => d.id === id))
      .filter((d): d is MargeDocument => Boolean(d));
    if (selectedDocs.length < 2) return;
    await onMergeDocuments(selectedDocs);
    setSelectedIds([]);
  };

  const submitFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = folderDraft.trim();
    if (!clean) return;
    await onCreateFolder(clean);
    setFolderDraft('');
    setCreatingFolder(false);
  };

  const commitRename = async (doc: MargeDocument) => {
    const clean = renameDraft.trim();
    setRenamingId(null);
    if (!clean || clean === doc.title) return;
    await onRenameDocument(doc, clean);
  };

  return (
    <div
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
          void onImportFiles(e.dataTransfer.files);
        }
      }}
      className="max-w-6xl mx-auto space-y-6"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void onImportFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Top Controls Row */}
      <section className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[var(--sk-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Rechercher un PDF ou une note…"
            aria-label="Rechercher un PDF"
            className="w-full h-10 pl-10 pr-3 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] placeholder:text-[var(--sk-muted)]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Trier les PDF"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-10 px-3 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
          >
            <option value="recent">Plus récents</option>
            <option value="name">Nom (A → Z)</option>
            <option value="size">Taille</option>
          </select>

          {selectedIds.length >= 2 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleMerge()}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Fusionner ({selectedIds.length})</span>
            </button>
          )}

          {selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="h-10 px-3 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              Annuler ({selectedIds.length})
            </button>
          )}

          <button
            type="button"
            disabled={busy}
            onClick={onOpenImagesToPdf}
            className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-50 cursor-pointer"
          >
            <Images className="w-4 h-4 text-[var(--sk-muted)]" />
            <span>Photos → PDF</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 h-10 px-4 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Importer PDF</span>
          </button>
        </div>
      </section>

      {/* Folders Bar */}
      <section className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[var(--sk-border)]">
        <button
          type="button"
          onClick={() => onSelectFolder('all')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
            activeFolderId === 'all'
              ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] font-semibold'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
          }`}
        >
          Tous ({documents.length})
        </button>

        <button
          type="button"
          onClick={() => onSelectFolder('unfiled')}
          className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
            activeFolderId === 'unfiled'
              ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] font-semibold'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
          }`}
        >
          Sans dossier ({documents.filter((d) => !d.folderId).length})
        </button>

        {folders.map((folder) => {
          const count = documents.filter((d) => d.folderId === folder.id).length;
          const active = activeFolderId === folder.id;
          return (
            <div key={folder.id} className="inline-flex items-center group">
              <button
                type="button"
                onClick={() => onSelectFolder(folder.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] font-semibold'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                <span>
                  {folder.name} ({count})
                </span>
              </button>
              {active && (
                <button
                  type="button"
                  onClick={() => void onDeleteFolder(folder.id)}
                  title={`Supprimer le dossier ${folder.name}`}
                  aria-label={`Supprimer le dossier ${folder.name}`}
                  className="w-6 h-6 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          );
        })}

        {creatingFolder ? (
          <form onSubmit={(e) => void submitFolder(e)} className="inline-flex items-center gap-1">
            <input
              type="text"
              autoFocus
              value={folderDraft}
              onChange={(e) => setFolderDraft(e.target.value)}
              placeholder="Nom du dossier…"
              className="h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-accent)] bg-[var(--sk-surface)] w-36"
            />
            <button
              type="submit"
              aria-label="Valider le dossier"
              className="w-8 h-8 rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] flex items-center justify-center cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setCreatingFolder(false);
                setFolderDraft('');
              }}
              aria-label="Annuler"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setCreatingFolder(true)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-accent)] cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>Nouveau dossier</span>
          </button>
        )}
      </section>

      {/* Drag highlight banner */}
      {dragHover && (
        <div className="rounded-xl border-2 border-dashed border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/50 p-6 text-center text-sm font-medium text-[var(--sk-accent)]">
          Relâchez vos fichiers PDF ici pour les ajouter à la bibliothèque locale.
        </div>
      )}

      {/* Empty State or Document Grid */}
      {documents.length === 0 ? (
        <section className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-10 md:p-14 text-center space-y-5">
          <div className="w-12 h-12 rounded-xl bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] mx-auto flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-base font-semibold">Votre bibliothèque PDF est prête</h2>
            <p className="text-sm text-[var(--sk-muted)] leading-relaxed">
              Déposez un ou plusieurs fichiers PDF ici. Vos documents restent stockés localement sur
              cet appareil : lecture, surlignage, caviardage, signature et fusion fonctionnent hors
              ligne.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              <span>Importer des PDF</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onOpenImagesToPdf}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-50 cursor-pointer"
            >
              <Images className="w-4 h-4 text-[var(--sk-muted)]" />
              <span>Photos → PDF</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void onCreateDemoPdf()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-50 cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 text-[var(--sk-muted)]" />
              <span>Charger un PDF de démonstration (3 pages)</span>
            </button>
          </div>
        </section>
      ) : filteredDocs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-10 text-center space-y-2">
          <p className="text-sm font-medium">Aucun PDF dans cette vue.</p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              onSelectFolder('all');
            }}
            className="text-xs font-medium text-[var(--sk-accent)] hover:underline cursor-pointer"
          >
            Afficher tous les PDF
          </button>
        </div>
      ) : (
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filteredDocs.map((doc) => {
            const isSelected = selectedIds.includes(doc.id);
            const isRenaming = renamingId === doc.id;
            const isConfirmingDelete = confirmDeleteId === doc.id;

            return (
              <article
                key={doc.id}
                className={`rounded-xl border bg-[var(--sk-surface)] overflow-hidden flex flex-col transition-colors ${
                  isSelected
                    ? 'border-[var(--sk-accent)]'
                    : 'border-[var(--sk-border)] hover:border-[var(--sk-border-strong)]'
                }`}
              >
                {/* Thumbnail Preview */}
                <div className="relative aspect-[4/3] bg-[var(--sk-surface-muted)] border-b border-[var(--sk-border)] overflow-hidden">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="w-full h-full flex items-center justify-center p-3 cursor-pointer"
                  >
                    {doc.thumbnailDataUrl ? (
                      <img
                        src={doc.thumbnailDataUrl}
                        alt={`Aperçu de ${doc.title}`}
                        className="max-h-full max-w-full object-contain rounded-sm shadow-xs border border-black/10 bg-white"
                      />
                    ) : (
                      <FileText className="w-10 h-10 text-[var(--sk-muted)]" />
                    )}
                  </button>

                  {/* Multi-select checkbox for Merge */}
                  <button
                    type="button"
                    onClick={() => toggleSelect(doc.id)}
                    aria-label={
                      isSelected
                        ? `Désélectionner ${doc.title}`
                        : `Sélectionner ${doc.title} pour fusionner`
                    }
                    title="Sélectionner pour fusionner plusieurs PDF"
                    className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[var(--sk-accent)] border-[var(--sk-accent)] text-[var(--sk-accent-ink)]'
                        : 'bg-[var(--sk-surface)]/90 border-[var(--sk-border-strong)] text-transparent hover:border-[var(--sk-ink)]'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Metadata & Actions */}
                <div className="p-3.5 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    {isRenaming ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          void commitRename(doc);
                        }}
                        className="flex items-center gap-1"
                      >
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onBlur={() => void commitRename(doc)}
                          className="flex-1 h-8 px-2 text-xs rounded-md border border-[var(--sk-accent)] bg-[var(--sk-bg)]"
                        />
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onOpenDocument(doc)}
                        className="text-left text-sm font-semibold leading-snug line-clamp-2 hover:text-[var(--sk-accent)] transition-colors cursor-pointer"
                      >
                        {doc.title}
                      </button>
                    )}

                    <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                      {doc.pageCount} page{doc.pageCount > 1 ? 's' : ''} · {formatBytes(doc.size)}
                      {doc.lastPage > 1 ? ` · p.${doc.lastPage}` : ''}
                    </p>
                  </div>

                  {isConfirmingDelete ? (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--sk-border)] text-xs">
                      <span className="text-red-600 dark:text-red-400 font-medium">Supprimer ?</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 rounded border border-[var(--sk-border)] cursor-pointer"
                        >
                          Non
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(null);
                            void onDeleteDocument(doc);
                          }}
                          className="px-2 py-1 rounded bg-red-600 text-white cursor-pointer"
                        >
                          Oui
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--sk-border)]">
                      <select
                        aria-label={`Dossier de ${doc.title}`}
                        value={doc.folderId ?? ''}
                        onChange={(e) =>
                          void onMoveDocument(doc, e.target.value ? e.target.value : null)
                        }
                        className="h-7 max-w-[120px] px-1.5 text-[11px] rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)] truncate"
                      >
                        <option value="">Sans dossier</option>
                        {folders.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingId(doc.id);
                            setRenameDraft(doc.title);
                          }}
                          title="Renommer"
                          aria-label={`Renommer ${doc.title}`}
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDuplicateDocument(doc)}
                          title="Dupliquer"
                          aria-label={`Dupliquer ${doc.title}`}
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(doc.id)}
                          title="Supprimer"
                          aria-label={`Supprimer ${doc.title}`}
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}
