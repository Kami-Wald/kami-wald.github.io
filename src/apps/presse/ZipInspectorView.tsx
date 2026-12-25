import { useRef, useState } from 'react';
import type JSZip from 'jszip';
import {
  Archive,
  ArrowRight,
  Download,
  File,
  Folder,
  FolderPlus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  extractZipEntryAsFile,
  inspectZipArchive,
  packFilesToZip,
  triggerBlobDownload,
  type ZipEntryInfo,
} from './engines';
import { formatBytes } from './types';

interface ZipInspectorViewProps {
  onSendFilesToQueue: (files: File[]) => void;
  notify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

export function ZipInspectorView({ onSendFilesToQueue, notify }: ZipInspectorViewProps) {
  const [mode, setMode] = useState<'inspect' | 'pack'>('inspect');

  // Inspect state
  const [loadedArchiveName, setLoadedArchiveName] = useState<string | null>(null);
  const [loadedArchiveSize, setLoadedArchiveSize] = useState<number>(0);
  const [loadedZip, setLoadedZip] = useState<JSZip | null>(null);
  const [entries, setEntries] = useState<ZipEntryInfo[]>([]);
  const [busy, setBusy] = useState(false);

  // Pack state
  const [packFiles, setPackFiles] = useState<File[]>([]);
  const [archiveTitle, setArchiveTitle] = useState('archive-presse');
  const [compressionLevel, setCompressionLevel] = useState<1 | 6 | 9>(6);
  const [packing, setPacking] = useState(false);

  const inspectInputRef = useRef<HTMLInputElement>(null);
  const packInputRef = useRef<HTMLInputElement>(null);

  const handleOpenZip = async (file: File) => {
    setBusy(true);
    try {
      const { zip, entries: parsed } = await inspectZipArchive(file);
      setLoadedZip(zip);
      setLoadedArchiveName(file.name);
      setLoadedArchiveSize(file.size);
      setEntries(parsed);
      notify(`${parsed.filter((e) => !e.isDir).length} fichier(s) lu(s) dans ${file.name}.`, 'success');
    } catch {
      notify('Impossible de lire cette archive ZIP (fichier corrompu ou chiffré).', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadEntry = async (entry: ZipEntryInfo) => {
    if (!loadedZip || entry.isDir) return;
    try {
      const f = await extractZipEntryAsFile(loadedZip, entry.path, entry.name);
      triggerBlobDownload(f, f.name);
    } catch {
      notify(`Extraction impossible pour ${entry.name}.`, 'error');
    }
  };

  const handleSendEntryToQueue = async (entry: ZipEntryInfo) => {
    if (!loadedZip || entry.isDir) return;
    try {
      const f = await extractZipEntryAsFile(loadedZip, entry.path, entry.name);
      onSendFilesToQueue([f]);
    } catch {
      notify(`Impossible de charger ${entry.name}.`, 'error');
    }
  };

  const handleSendAllToQueue = async () => {
    if (!loadedZip) return;
    const fileEntries = entries.filter((e) => !e.isDir);
    if (fileEntries.length === 0) return;
    setBusy(true);
    try {
      const extracted: File[] = [];
      for (const e of fileEntries.slice(0, 40)) {
        extracted.push(await extractZipEntryAsFile(loadedZip, e.path, e.name));
      }
      onSendFilesToQueue(extracted);
    } catch {
      notify('Erreur lors de l’extraction groupée.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleBuildZip = async () => {
    if (packFiles.length === 0) return;
    setPacking(true);
    try {
      const blob = await packFilesToZip(
        packFiles.map((f) => ({ filename: f.name, blob: f })),
        compressionLevel,
      );
      const safeName = (archiveTitle.trim() || 'archive-presse').replace(/\.zip$/i, '');
      triggerBlobDownload(blob, `${safeName}.zip`);
      notify(`Archive « ${safeName}.zip » créée (${formatBytes(blob.size)}).`, 'success');
    } catch {
      notify('Échec lors de la création du ZIP.', 'error');
    } finally {
      setPacking(false);
    }
  };

  const fileCount = entries.filter((e) => !e.isDir).length;
  const totalPackSize = packFiles.reduce((acc, f) => acc + f.size, 0);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold tracking-tight text-[var(--sk-ink)]">
            Atelier ZIP local
          </h2>
          <p className="text-xs text-[var(--sk-muted)] mt-0.5">
            Inspectez le contenu d’une archive, extrayez un fichier isolé vers la file de conversion ou regroupez un lot en ZIP.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--sk-surface-muted)]">
          <button
            type="button"
            onClick={() => setMode('inspect')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'inspect'
                ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            Ouvrir & extraire
          </button>
          <button
            type="button"
            onClick={() => setMode('pack')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'pack'
                ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            Créer un ZIP ({packFiles.length})
          </button>
        </div>
      </div>

      {mode === 'inspect' ? (
        <div className="space-y-5">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) void handleOpenZip(f);
            }}
            className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-6 py-8 text-center"
          >
            <input
              ref={inspectInputRef}
              type="file"
              accept=".zip,application/zip"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleOpenZip(f);
                e.target.value = '';
              }}
            />
            <Archive className="w-7 h-7 mx-auto text-[#2B7A57] mb-2.5" strokeWidth={1.7} />
            <p className="text-sm font-medium text-[var(--sk-ink)]">
              Déposez une archive .zip pour explorer son contenu hors ligne
            </p>
            <p className="text-xs text-[var(--sk-muted)] mt-1">
              Les fichiers sont lus en mémoire uniquement, rien n’est envoyé en ligne.
            </p>
            <button
              type="button"
              onClick={() => inspectInputRef.current?.click()}
              disabled={busy}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {busy ? 'Lecture en cours…' : 'Choisir un fichier .zip'}
            </button>
          </div>

          {loadedArchiveName && (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
              <div className="px-4 py-3 border-b border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--sk-ink)] truncate">
                    {loadedArchiveName}
                  </p>
                  <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                    {fileCount} fichier{fileCount > 1 ? 's' : ''} · {formatBytes(loadedArchiveSize)}
                  </p>
                </div>

                {fileCount > 0 && (
                  <button
                    type="button"
                    onClick={() => void handleSendAllToQueue()}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Tout envoyer vers la file
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="divide-y divide-[var(--sk-border)] max-h-[48vh] overflow-y-auto">
                {entries.map((entry) => (
                  <div
                    key={entry.path}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-[var(--sk-surface-muted)]/40 transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {entry.isDir ? (
                        <Folder className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                      ) : (
                        <File className="w-4 h-4 text-[#2B7A57] shrink-0" />
                      )}
                      <span className="text-xs text-[var(--sk-ink)] truncate font-mono">
                        {entry.path}
                      </span>
                    </div>

                    {!entry.isDir && (
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                          {entry.uncompressedSize > 0 ? formatBytes(entry.uncompressedSize) : '—'}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleSendEntryToQueue(entry)}
                          className="text-xs font-medium text-[#2B7A57] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          Convertir
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDownloadEntry(entry)}
                          title="Extraire ce fichier"
                          aria-label={`Extraire ${entry.name}`}
                          className="p-1.5 rounded-md text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const dropped = Array.from(e.dataTransfer.files ?? []);
              if (dropped.length > 0) setPackFiles((prev) => [...prev, ...dropped]);
            }}
            className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-6 py-7 text-center"
          >
            <input
              ref={packInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                const picked = Array.from(e.target.files ?? []);
                if (picked.length > 0) setPackFiles((prev) => [...prev, ...picked]);
                e.target.value = '';
              }}
            />
            <FolderPlus className="w-6 h-6 mx-auto text-[#2B7A57] mb-2" strokeWidth={1.7} />
            <p className="text-sm font-medium text-[var(--sk-ink)]">
              Ajoutez les fichiers à regrouper dans une archive .zip
            </p>
            <button
              type="button"
              onClick={() => packInputRef.current?.click()}
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-[var(--sk-border-strong)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              Sélectionner des fichiers
            </button>
          </div>

          {packFiles.length > 0 && (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
              <div className="p-4 border-b border-[var(--sk-border)] flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-3">
                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-[var(--sk-muted)]">
                      Nom de l’archive
                    </span>
                    <div className="flex items-center">
                      <input
                        type="text"
                        value={archiveTitle}
                        onChange={(e) => setArchiveTitle(e.target.value)}
                        className="px-2.5 py-1.5 text-xs rounded-l-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                      />
                      <span className="px-2 py-1.5 text-xs font-mono text-[var(--sk-muted)] border border-l-0 border-[var(--sk-border)] rounded-r-lg bg-[var(--sk-surface-muted)]">
                        .zip
                      </span>
                    </div>
                  </label>

                  <label className="space-y-1">
                    <span className="block text-[11px] font-medium text-[var(--sk-muted)]">
                      Compression
                    </span>
                    <select
                      value={compressionLevel}
                      onChange={(e) => setCompressionLevel(Number(e.target.value) as 1 | 6 | 9)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                    >
                      <option value={1}>Rapide</option>
                      <option value={6}>Équilibrée</option>
                      <option value={9}>Maximale</option>
                    </select>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPackFiles([])}
                    className="px-3 py-1.5 rounded-lg text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                  >
                    Vider
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBuildZip()}
                    disabled={packing}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {packing ? 'Création…' : `Créer le ZIP (${formatBytes(totalPackSize)})`}
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[var(--sk-border)] max-h-[42vh] overflow-y-auto">
                {packFiles.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="truncate text-[var(--sk-ink)]">{f.name}</span>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {formatBytes(f.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setPackFiles((prev) => prev.filter((_, i) => i !== idx))}
                        aria-label={`Retirer ${f.name}`}
                        className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
