import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  Lock,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import {
  createBackupZip,
  inspectBackupZip,
  restoreParsedBackup,
  triggerBlobDownload,
  type ParsedBackupArchive,
} from '../core/backup';
import { getAppById } from '../core/registry';
import { formatBytes, getSafetyBackupBlob, listSafetyBackups } from '../core/storage';
import type { AppId, SafetyBackupSummary } from '../core/types';
import { useSuite } from './SuiteContext';

export function BackupModal() {
  const { backupModalScope, closeBackupModal, reloadFromStorage, notify } = useSuite();

  const [exportScope, setExportScope] = useState<'suite' | AppId>('suite');
  const [encryptExport, setEncryptExport] = useState(false);
  const [exportPassword, setExportPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const [importFile, setImportFile] = useState<File | null>(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [importPassword, setImportPassword] = useState('');
  const [parsedArchive, setParsedArchive] = useState<ParsedBackupArchive | null>(null);
  const [downloadSafetyCopy, setDownloadSafetyCopy] = useState(true);
  const [importError, setImportError] = useState<string | null>(null);

  const [safetyList, setSafetyList] = useState<SafetyBackupSummary[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!backupModalScope) return;
    setExportScope(backupModalScope);
    setImportFile(null);
    setNeedsPassword(false);
    setImportPassword('');
    setParsedArchive(null);
    setImportError(null);
    void listSafetyBackups().then(setSafetyList);
  }, [backupModalScope]);

  useEffect(() => {
    if (!backupModalScope) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBackupModal();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [backupModalScope, closeBackupModal]);

  if (!backupModalScope) return null;

  const activeAppLabel =
    backupModalScope !== 'suite' ? getAppById(backupModalScope).name : null;

  const handleExport = async () => {
    if (encryptExport && exportPassword.trim().length < 4) {
      notify('Choisissez un mot de passe d’au moins 4 caractères.', 'error');
      return;
    }
    setBusy(true);
    try {
      const result = await createBackupZip({
        scope: exportScope,
        password: encryptExport ? exportPassword.trim() : undefined,
      });
      triggerBlobDownload(result.blob, result.filename);
      notify(`Archive « ${result.filename} » téléchargée.`, 'success');
      setExportPassword('');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Échec de l’export.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const inspectFile = async (file: File, password?: string) => {
    setBusy(true);
    setImportError(null);
    try {
      const outcome = await inspectBackupZip(file, password);
      if (outcome.needsPassword) {
        setNeedsPassword(true);
        setParsedArchive(null);
      } else {
        setNeedsPassword(false);
        setParsedArchive(outcome.parsed);
      }
    } catch (err) {
      setParsedArchive(null);
      setImportError(err instanceof Error ? err.message : 'Archive illisible.');
    } finally {
      setBusy(false);
    }
  };

  const handleSelectFile = (file: File | undefined) => {
    if (!file) return;
    setImportFile(file);
    setImportPassword('');
    void inspectFile(file);
  };

  const handleRestore = async () => {
    if (!parsedArchive) return;
    setBusy(true);
    try {
      await restoreParsedBackup(parsedArchive, { downloadSafetyCopy });
      await reloadFromStorage();
      setSafetyList(await listSafetyBackups());
      setParsedArchive(null);
      setImportFile(null);
      notify('Restauration terminée. Une copie de sécurité a été conservée.', 'success');
      closeBackupModal();
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Erreur lors de la restauration.');
    } finally {
      setBusy(false);
    }
  };

  const handleDownloadSafety = async (item: SafetyBackupSummary) => {
    const blob = await getSafetyBackupBlob(item.id);
    if (!blob) {
      notify('Copie de sécurité introuvable.', 'error');
      return;
    }
    triggerBlobDownload(blob, `${item.id}-${item.scope}.zip`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sauvegardes et restauration Skouar"
      onClick={closeBackupModal}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-2xl w-full max-h-[88vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
      >
        <div className="px-6 h-14 border-b border-[var(--sk-border)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Archive className="w-4 h-4 text-[var(--sk-accent)]" />
            <h2 className="text-base font-semibold">Sauvegardes &amp; Restauration</h2>
          </div>
          <button
            type="button"
            onClick={closeBackupModal}
            aria-label="Fermer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-8">
          {/* Section 1: Export */}
          <section className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold">Exporter une archive de sauvegarde (ZIP)</h3>
              <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                Les archives permettent de récupérer vos données sur cet appareil ou un autre. Les
                exports de livrables (PDF, PNG, CSV) restent dans chaque application.
              </p>
            </div>

            {activeAppLabel && (
              <div className="inline-flex items-center gap-1 p-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]">
                <button
                  type="button"
                  onClick={() => setExportScope(backupModalScope)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    exportScope !== 'suite'
                      ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)]'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  Uniquement {activeAppLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setExportScope('suite')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                    exportScope === 'suite'
                      ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)]'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  Toute la suite Skouar
                </button>
              </div>
            )}

            <div className="space-y-3 rounded-lg border border-[var(--sk-border)] p-4 bg-[var(--sk-bg)]/50">
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={encryptExport}
                  onChange={(e) => setEncryptExport(e.target.checked)}
                  className="mt-0.5 accent-[var(--sk-accent)]"
                />
                <div className="space-y-0.5">
                  <span className="text-sm font-medium flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                    Protéger cette sauvegarde par mot de passe (AES-GCM)
                  </span>
                  <span className="block text-xs text-[var(--sk-muted)]">
                    Utile si vous stockez le ZIP sur un cloud ou une clé USB. Attention : sans
                    serveur, un mot de passe oublié rend l’archive définitivement illisible.
                  </span>
                </div>
              </label>

              {encryptExport && (
                <input
                  type="password"
                  value={exportPassword}
                  onChange={(e) => setExportPassword(e.target.value)}
                  placeholder="Mot de passe de chiffrement (min. 4 caractères)…"
                  className="w-full h-10 px-3 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
              )}
            </div>

            <button
              type="button"
              onClick={() => void handleExport()}
              disabled={busy}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                {exportScope === 'suite'
                  ? 'Télécharger la sauvegarde complète'
                  : `Télécharger la sauvegarde de ${getAppById(exportScope).name}`}
              </span>
            </button>
          </section>

          {/* Section 2: Import & Validated Restore */}
          <section className="space-y-4 pt-6 border-t border-[var(--sk-border)]">
            <div>
              <h3 className="text-sm font-semibold">Restaurer depuis une archive Skouar</h3>
              <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                L’archive est vérifiée et son impact affiché avant toute écriture. Une copie de
                sécurité automatique est créée avant modification.
              </p>
            </div>

            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                handleSelectFile(e.dataTransfer.files?.[0]);
              }}
              className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-bg)]/50 p-6 text-center space-y-2.5"
            >
              <Upload className="w-5 h-5 text-[var(--sk-muted)] mx-auto" />
              <p className="text-sm font-medium">
                {importFile ? importFile.name : 'Glissez un fichier .zip Skouar ici'}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                Choisir une archive
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => {
                  handleSelectFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>

            {importError && (
              <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-red-300 dark:border-red-900/60 bg-red-50 dark:bg-red-950/30 text-xs text-red-800 dark:text-red-200">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{importError}</span>
              </div>
            )}

            {needsPassword && importFile && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="password"
                  value={importPassword}
                  onChange={(e) => setImportPassword(e.target.value)}
                  placeholder="Archive chiffrée — saisissez le mot de passe…"
                  className="flex-1 h-10 px-3 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
                <button
                  type="button"
                  onClick={() => void inspectFile(importFile, importPassword)}
                  disabled={busy || !importPassword.trim()}
                  className="px-4 h-10 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] disabled:opacity-50 cursor-pointer"
                >
                  Déverrouiller
                </button>
              </div>
            )}

            {parsedArchive && (
              <div className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-bg)] p-4 space-y-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <ShieldCheck className="w-4 h-4 text-[var(--sk-accent)]" />
                  <span>Aperçu avant restauration</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs font-mono-tabular">
                  <div>
                    <span className="text-[var(--sk-muted)] block">Périmètre</span>
                    <span className="font-semibold">
                      {parsedArchive.manifest.scope === 'suite'
                        ? 'Toute la suite'
                        : getAppById(parsedArchive.manifest.scope).name}
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--sk-muted)] block">Éléments</span>
                    <span className="font-semibold">
                      {parsedArchive.records.length} fiches · {parsedArchive.blobs.length} fichiers
                    </span>
                  </div>
                  <div>
                    <span className="text-[var(--sk-muted)] block">Date archive</span>
                    <span className="font-semibold">
                      {new Date(parsedArchive.manifest.createdAt).toLocaleDateString('fr-FR')}
                    </span>
                  </div>
                </div>

                <ul className="space-y-1 text-xs text-[var(--sk-muted)]">
                  {parsedArchive.preview.warnings.map((w) => (
                    <li key={w}>— {w}</li>
                  ))}
                </ul>

                <label className="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={downloadSafetyCopy}
                    onChange={(e) => setDownloadSafetyCopy(e.target.checked)}
                    className="accent-[var(--sk-accent)]"
                  />
                  <span>Télécharger aussi la copie de secours avant remplacement</span>
                </label>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setParsedArchive(null);
                      setImportFile(null);
                    }}
                    className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRestore()}
                    disabled={busy}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Confirmer la restauration</span>
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Local Safety Backups */}
          {safetyList.length > 0 && (
            <section className="space-y-2.5 pt-6 border-t border-[var(--sk-border)]">
              <h3 className="text-sm font-semibold">Copies de sécurité automatiques locales</h3>
              <div className="rounded-lg border border-[var(--sk-border)] divide-y divide-[var(--sk-border)]">
                {safetyList.map((item) => (
                  <div
                    key={item.id}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium truncate">{item.reason}</p>
                      <p className="text-[var(--sk-muted)] font-mono-tabular">
                        {new Date(item.createdAt).toLocaleString('fr-FR')} ·{' '}
                        {formatBytes(item.size)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDownloadSafety(item)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>ZIP</span>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
