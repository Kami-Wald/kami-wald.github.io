import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Download,
  Eye,
  FileAudio,
  FileCode2,
  FileImage,
  FileSpreadsheet,
  FileText,
  Film,
  Inbox,
  Layers,
  Loader2,
  Music,
  Play,
  RefreshCw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Upload,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { BatchRenameBar } from './BatchRenameBar';
import { CompareModal } from './CompareModal';
import {
  convertQueueItem,
  createDemoBatchFiles,
  getSuggestedSkouarApp,
  mergeImagesToAnimatedGif,
  packFilesToZip,
  probeAudioDuration,
  probeVideoMetadata,
  readImagePreviewAndDimensions,
  renderPdfFirstPageThumb,
  triggerBlobDownload,
} from './engines';
import { Id3EditorView } from './Id3EditorView';
import { detectMagicFormat, inspectFileMetadata } from './magicAndMeta';
import { MixedPdfModal } from './MixedPdfModal';
import { BUILTIN_PROFILES, loadCustomProfiles, saveCustomProfiles } from './storage';
import {
  CATEGORY_LABELS,
  DEFAULT_CONVERSION_OPTIONS,
  DEFAULT_RENAME_CONFIG,
  formatBytes,
  getAllowedTargetsForCategory,
  getDefaultTargetForFile,
  TARGET_LABELS,
  type AspectCropPreset,
  type AudioOutputFormat,
  type BatchRenameConfig,
  type ConversionOptions,
  type DataOutputFormat,
  type FileCategory,
  type ImageOutputFormat,
  type PdfOutputFormat,
  type PresseProfile,
  type QueueItem,
  type TargetFormat,
  type TextOutputFormat,
  type VideoOutputFormat,
} from './types';
import { ZipInspectorView } from './ZipInspectorView';

const PRESSE_MANIFEST = getAppById('presse');

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.round(sec % 60);
  return m > 0 ? `${m} min ${String(s).padStart(2, '0')} s` : `${s} s`;
}

function CategoryGlyph({ category }: { category: FileCategory }) {
  switch (category) {
    case 'image':
      return <FileImage className="w-4 h-4 text-[#2B7A57]" />;
    case 'pdf':
      return <FileText className="w-4 h-4 text-rose-600 dark:text-rose-400" />;
    case 'audio':
      return <FileAudio className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />;
    case 'video':
      return <Film className="w-4 h-4 text-violet-600 dark:text-violet-400" />;
    case 'data':
      return <FileSpreadsheet className="w-4 h-4 text-emerald-700 dark:text-emerald-400" />;
    case 'zip':
      return <Archive className="w-4 h-4 text-amber-700 dark:text-amber-400" />;
    default:
      return <FileCode2 className="w-4 h-4 text-[var(--sk-muted)]" />;
  }
}

export default function PresseApp() {
  const {
    activeSectionId,
    setActiveSectionId,
    getInboxForApp,
    routeFileToApp,
    notify,
  } = useSuite();

  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [options, setOptions] = useState<ConversionOptions>({ ...DEFAULT_CONVERSION_OPTIONS });
  const [renameConfig, setRenameConfig] = useState<BatchRenameConfig>({ ...DEFAULT_RENAME_CONFIG });
  const [showRenameBar, setShowRenameBar] = useState(false);
  const [activeProfileId, setActiveProfileId] = useState<string | null>(null);
  const [customProfiles, setCustomProfiles] = useState<PresseProfile[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [isPackingZip, setIsPackingZip] = useState(false);
  const [isBuildingGif, setIsBuildingGif] = useState(false);
  const [mixedPdfOpen, setMixedPdfOpen] = useState(false);
  const [pendingId3Files, setPendingId3Files] = useState<File[]>([]);
  const [inspectModal, setInspectModal] = useState<{
    itemId: string;
    tab: 'compare' | 'metadata' | 'text';
  } | null>(null);

  const [savingProfileOpen, setSavingProfileOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileDesc, setNewProfileDesc] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const inboxItems = getInboxForApp('presse');

  useEffect(() => {
    void loadCustomProfiles().then(setCustomProfiles);
  }, []);

  const queueRef = useRef<QueueItem[]>(queue);
  queueRef.current = queue;
  useEffect(() => {
    return () => {
      queueRef.current.forEach((item) => {
        if (item.output?.previewUrl?.startsWith('blob:')) {
          URL.revokeObjectURL(item.output.previewUrl);
        }
      });
    };
  }, []);

  const addFilesToQueue = useCallback(
    async (rawFiles: File[]) => {
      if (rawFiles.length === 0) return;

      const addedItems: QueueItem[] = [];
      let zipRouted = 0;

      for (const file of rawFiles) {
        const detection = await detectMagicFormat(file);

        if (detection.category === 'zip') {
          zipRouted += 1;
          continue;
        }

        const { report, pageCount } = await inspectFileMetadata(file, detection);

        let previewUrl: string | undefined;
        let dimensions: { width: number; height: number } | undefined;
        let detectedPages = pageCount;
        let durationSec: number | undefined;

        if (detection.category === 'image') {
          try {
            const info = await readImagePreviewAndDimensions(file, detection.ext);
            previewUrl = info.previewUrl;
            dimensions = { width: info.width, height: info.height };
          } catch {
            // Keep cleanly even if preview fails (e.g. exotic image)
          }
        } else if (detection.category === 'pdf') {
          try {
            const pdfInfo = await renderPdfFirstPageThumb(file);
            previewUrl = pdfInfo.previewUrl;
            detectedPages = pdfInfo.pageCount;
          } catch {
            // Encrypted or malformed PDF
          }
        } else if (detection.category === 'audio') {
          durationSec = await probeAudioDuration(file);
        } else if (detection.category === 'video') {
          const vidInfo = await probeVideoMetadata(file);
          previewUrl = vidInfo.previewUrl;
          durationSec = vidInfo.durationSec;
          dimensions = vidInfo.dimensions;
        }

        const activeProfile = [...BUILTIN_PROFILES, ...customProfiles].find(
          (p) => p.id === activeProfileId,
        );
        let targetFormat = getDefaultTargetForFile(detection.category, detection.ext);
        if (activeProfile) {
          if (detection.category === 'image') targetFormat = activeProfile.imageTarget;
          else if (detection.category === 'pdf') targetFormat = activeProfile.pdfTarget;
          else if (detection.category === 'audio') targetFormat = activeProfile.audioTarget;
          else if (detection.category === 'video' && activeProfile.videoTarget) {
            targetFormat = activeProfile.videoTarget;
          } else if (detection.category === 'data') targetFormat = activeProfile.dataTarget;
          else if (detection.category === 'text') targetFormat = activeProfile.textTarget;
        }

        addedItems.push({
          id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          originalName: file.name,
          originalSize: file.size,
          detectedFormat: detection.format,
          detectedExt: detection.ext,
          extensionMismatch: detection.extensionMismatch,
          category: detection.category,
          previewUrl,
          dimensions,
          pageCount: detectedPages,
          durationSec,
          metadata: report,
          targetFormat,
          status: 'idle',
          progress: 0,
        });
      }

      if (addedItems.length > 0) {
        setQueue((prev) => [...prev, ...addedItems]);
        if (activeSectionId !== 'queue') setActiveSectionId('queue');
        notify(
          `${addedItems.length} fichier${addedItems.length > 1 ? 's' : ''} prêt${addedItems.length > 1 ? 's' : ''} dans la file.`,
          'success',
        );
      }

      if (zipRouted > 0) {
        notify(
          'Les archives .zip s’ouvrent dans la section « Archives ZIP » pour inspection et extraction.',
          'info',
        );
        if (addedItems.length === 0) setActiveSectionId('zip');
      }
    },
    [activeProfileId, activeSectionId, customProfiles, notify, setActiveSectionId],
  );

  const handleLoadDemoFiles = async () => {
    try {
      const demos = await createDemoBatchFiles();
      await addFilesToQueue(demos);
    } catch {
      notify('Impossible de générer les fichiers de démonstration.', 'error');
    }
  };

  const applyProfile = (profile: PresseProfile) => {
    setActiveProfileId(profile.id);
    setOptions((prev) => ({ ...DEFAULT_CONVERSION_OPTIONS, ...prev, ...profile.options }));
    if (profile.rename) {
      setRenameConfig((prev) => ({ ...prev, ...profile.rename }));
      if (profile.rename.enabled) setShowRenameBar(true);
    }
    setQueue((prev) =>
      prev.map((item) => {
        let nextTarget = item.targetFormat;
        if (item.category === 'image') nextTarget = profile.imageTarget;
        else if (item.category === 'pdf') nextTarget = profile.pdfTarget;
        else if (item.category === 'audio') nextTarget = profile.audioTarget;
        else if (item.category === 'video' && profile.videoTarget) nextTarget = profile.videoTarget;
        else if (item.category === 'data') nextTarget = profile.dataTarget;
        else if (item.category === 'text') nextTarget = profile.textTarget;
        return { ...item, targetFormat: nextTarget, status: 'idle', progress: 0 };
      }),
    );
    if (activeSectionId !== 'queue') setActiveSectionId('queue');
    notify(`Recette « ${profile.name} » appliquée.`, 'success');
  };

  const handleConvertOne = async (itemId: string) => {
    const idx = queueRef.current.findIndex((q) => q.id === itemId);
    if (idx === -1) return;
    const targetItem = queueRef.current[idx];

    setQueue((prev) =>
      prev.map((q) =>
        q.id === itemId
          ? {
              ...q,
              status: 'processing',
              progress: 5,
              progressLabel: 'Démarrage…',
              error: undefined,
              warning: undefined,
            }
          : q,
      ),
    );

    try {
      const { output, warning } = await convertQueueItem(
        targetItem,
        options,
        renameConfig,
        idx,
        (pct, label) => {
          setQueue((prev) =>
            prev.map((q) => (q.id === itemId ? { ...q, progress: pct, progressLabel: label } : q)),
          );
        },
      );

      setQueue((prev) =>
        prev.map((q) => {
          if (q.id !== itemId) return q;
          if (q.output?.previewUrl?.startsWith('blob:')) {
            URL.revokeObjectURL(q.output.previewUrl);
          }
          return {
            ...q,
            status: 'done',
            progress: 100,
            progressLabel: undefined,
            warning,
            output,
          };
        }),
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur de conversion locale.';
      setQueue((prev) =>
        prev.map((q) =>
          q.id === itemId
            ? { ...q, status: 'error', progress: 0, progressLabel: undefined, error: msg }
            : q,
        ),
      );
    }
  };

  const handleConvertAll = async () => {
    if (queue.length === 0 || isBatchRunning) return;
    setIsBatchRunning(true);
    let okCount = 0;
    let errCount = 0;

    try {
      const ids = queue.map((q) => q.id);
      for (const id of ids) {
        const current = queueRef.current.find((q) => q.id === id);
        if (!current) continue;
        await handleConvertOne(id);
        const updated = queueRef.current.find((q) => q.id === id);
        if (updated?.status === 'done') okCount += 1;
        else if (updated?.status === 'error') errCount += 1;
      }

      if (okCount > 0 && errCount === 0) {
        notify(
          `${okCount} fichier${okCount > 1 ? 's' : ''} converti${okCount > 1 ? 's' : ''} hors ligne.`,
          'success',
        );
      } else if (errCount > 0) {
        notify(`${okCount} converti(s), ${errCount} erreur(s).`, 'error');
      }
    } finally {
      setIsBatchRunning(false);
    }
  };

  const handleDownloadAllZip = async () => {
    const doneItems = queue.filter((q) => q.status === 'done' && q.output);
    if (doneItems.length === 0) return;
    setIsPackingZip(true);
    try {
      const zipBlob = await packFilesToZip(
        doneItems.map((q) => ({ filename: q.output!.filename, blob: q.output!.blob })),
        6,
      );
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(zipBlob, `presse-lot-${stamp}.zip`);
      notify(
        `Lot de ${doneItems.length} fichiers téléchargé (${formatBytes(zipBlob.size)}).`,
        'success',
      );
    } catch {
      notify('Erreur lors de la création de l’archive ZIP.', 'error');
    } finally {
      setIsPackingZip(false);
    }
  };

  const handleBuildAnimatedGif = async () => {
    const imgs = queue.filter((q) => q.category === 'image');
    if (imgs.length < 2 || isBuildingGif) return;
    setIsBuildingGif(true);
    try {
      const gifBlob = await mergeImagesToAnimatedGif(
        imgs.map((i) => i.file),
        { fps: options.gifFps, width: options.gifWidth },
      );
      const stamp = new Date().toISOString().slice(0, 10);
      triggerBlobDownload(gifBlob, `animation-${stamp}.gif`);
      notify(
        `GIF animé créé à partir de ${imgs.length} images (${formatBytes(gifBlob.size)}).`,
        'success',
      );
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'Impossible de générer le GIF animé.',
        'error',
      );
    } finally {
      setIsBuildingGif(false);
    }
  };

  const handleSendMp3ToId3Studio = (file: File) => {
    setPendingId3Files([file]);
    setActiveSectionId('audio-tags');
  };

  const handleSaveCustomProfile = async () => {
    const name = newProfileName.trim();
    if (!name) return;

    const firstByCat = (cat: FileCategory) => queue.find((q) => q.category === cat)?.targetFormat;
    const profile: PresseProfile = {
      id: `custom-${Date.now()}`,
      name,
      description:
        newProfileDesc.trim() ||
        'Profil personnalisé enregistré localement avec vos réglages actuels.',
      tag: 'Personnel',
      imageTarget: (firstByCat('image') as ImageOutputFormat | undefined) ?? 'webp',
      pdfTarget: (firstByCat('pdf') as PdfOutputFormat | undefined) ?? 'pdf-compress',
      audioTarget: (firstByCat('audio') as AudioOutputFormat | undefined) ?? 'mp3',
      videoTarget: (firstByCat('video') as VideoOutputFormat | undefined) ?? 'video-mp3',
      dataTarget: (firstByCat('data') as DataOutputFormat | undefined) ?? 'csv',
      textTarget: (firstByCat('text') as TextOutputFormat | undefined) ?? 'html',
      options: { ...options },
      rename: renameConfig.enabled ? { ...renameConfig } : undefined,
    };

    const next = [profile, ...customProfiles];
    setCustomProfiles(next);
    setActiveProfileId(profile.id);
    setSavingProfileOpen(false);
    setNewProfileName('');
    setNewProfileDesc('');
    await saveCustomProfiles(next);
    notify(`Profil « ${profile.name} » enregistré.`, 'success');
  };

  const handleDeleteCustomProfile = async (id: string) => {
    const next = customProfiles.filter((p) => p.id !== id);
    setCustomProfiles(next);
    if (activeProfileId === id) setActiveProfileId(null);
    await saveCustomProfiles(next);
    notify('Profil supprimé.', 'info');
  };

  const handleConsumeInbox = async (onlyId?: string) => {
    const targets = onlyId ? inboxItems.filter((i) => i.id === onlyId) : [...inboxItems];
    const files: File[] = [];
    for (const item of targets) {
      const consumed = consumeInboxItem('presse', item.id);
      if (consumed) {
        files.push(
          new File([consumed.blob], consumed.name, {
            type: consumed.mimeType || consumed.blob.type,
          }),
        );
      }
    }
    if (files.length > 0) await addFilesToQueue(files);
  };

  const handleRemoveItem = (id: string) => {
    setQueue((prev) => {
      const found = prev.find((q) => q.id === id);
      if (found?.output?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(found.output.previewUrl);
      }
      return prev.filter((q) => q.id !== id);
    });
  };

  const handleClearQueue = () => {
    queue.forEach((item) => {
      if (item.output?.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(item.output.previewUrl);
      }
    });
    setQueue([]);
  };

  const handleApplyTargetToCategory = (category: FileCategory, target: TargetFormat) => {
    setQueue((prev) =>
      prev.map((q) => (q.category === category ? { ...q, targetFormat: target, status: 'idle' } : q)),
    );
    notify(
      `Format ${TARGET_LABELS[target]} appliqué à tous les fichiers ${CATEGORY_LABELS[category]}.`,
      'info',
    );
  };

  const categoriesPresent = useMemo(() => {
    const set = new Set<FileCategory>();
    queue.forEach((q) => set.add(q.category));
    return set;
  }, [queue]);

  const hasSvgTarget = useMemo(() => queue.some((q) => q.targetFormat === 'svg'), [queue]);
  const hasVideoAudioTarget = useMemo(
    () => queue.some((q) => q.targetFormat === 'video-mp3' || q.targetFormat === 'video-wav'),
    [queue],
  );

  const batchStats = useMemo(() => {
    const done = queue.filter((q) => q.status === 'done' && q.output);
    const totalIn = done.reduce((acc, q) => acc + q.originalSize, 0);
    const totalOut = done.reduce((acc, q) => acc + (q.output?.size ?? 0), 0);
    const saved = totalIn - totalOut;
    const pct = totalIn > 0 ? Math.round((saved / totalIn) * 100) : 0;
    const strippedTotal = done.reduce((acc, q) => acc + (q.output?.strippedCount ?? 0), 0);
    const imageCount = queue.filter((q) => q.category === 'image').length;
    const pdfOrImgCount = queue.filter((q) => q.category === 'image' || q.category === 'pdf').length;
    return {
      doneCount: done.length,
      totalIn,
      totalOut,
      saved,
      pct,
      strippedTotal,
      imageCount,
      pdfOrImgCount,
    };
  }, [queue]);

  const inspectedItem = inspectModal
    ? queue.find((q) => q.id === inspectModal.itemId) ?? null
    : null;

  const section = activeSectionId ?? 'queue';

  return (
    <AppShell
      app={PRESSE_MANIFEST}
      onImportAction={() => fileInputRef.current?.click()}
      importLabel="Ajouter des fichiers"
      headerActions={
        section === 'queue' && queue.length > 0 ? (
          <button
            type="button"
            onClick={() => void handleConvertAll()}
            disabled={isBatchRunning}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isBatchRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {isBatchRunning ? 'Conversion…' : `Tout convertir (${queue.length})`}
          </button>
        ) : undefined
      }
      statusLine={
        <>
          <span>
            {queue.length === 0
              ? 'Session locale · aucun fichier envoyé en ligne'
              : `${queue.length} fichier${queue.length > 1 ? 's' : ''} en file · ${batchStats.doneCount} terminé${batchStats.doneCount > 1 ? 's' : ''}`}
          </span>
          <span>
            {batchStats.doneCount > 0
              ? batchStats.saved >= 0
                ? `${formatBytes(batchStats.saved)} économisés (−${batchStats.pct} %)${
                    batchStats.strippedTotal > 0
                      ? ` · ${batchStats.strippedTotal} métadonnée${batchStats.strippedTotal > 1 ? 's' : ''} retirée${batchStats.strippedTotal > 1 ? 's' : ''}`
                      : ''
                  }`
                : `Sortie totale : ${formatBytes(batchStats.totalOut)}`
              : 'Images & HEIC · PDF · Vidéo → MP3/GIF · Office (.docx/.xlsx) · ID3 · ZIP'}
          </span>
        </>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files ?? []);
          if (picked.length > 0) void addFilesToQueue(picked);
          e.target.value = '';
        }}
      />

      {/* SECTION: INBOX */}
      {section === '__inbox' && (
        <div className="max-w-4xl mx-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[var(--sk-ink)]">
                Boîte de réception Presse
              </h2>
              <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                Fichiers déposés depuis le lanceur Skouar ou transmis par une autre application.
              </p>
            </div>
            {inboxItems.length > 0 && (
              <button
                type="button"
                onClick={() => void handleConsumeInbox()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] cursor-pointer whitespace-nowrap"
              >
                Tout charger dans la file ({inboxItems.length})
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {inboxItems.length === 0 ? (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-10 text-center">
              <Inbox className="w-7 h-7 mx-auto text-[var(--sk-muted)] mb-2" />
              <p className="text-sm font-medium text-[var(--sk-ink)]">Boîte de réception vide</p>
              <p className="text-xs text-[var(--sk-muted)] mt-1">
                Glissez un fichier directement dans la file de conversion pour démarrer.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] divide-y divide-[var(--sk-border)] overflow-hidden">
              {inboxItems.map((item) => (
                <div
                  key={item.id}
                  className="px-4 py-3 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--sk-ink)] truncate">{item.name}</p>
                    <p className="text-[var(--sk-muted)] font-mono-tabular mt-0.5">
                      {formatBytes(item.size)} · reçu depuis {item.sourceAppId}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleConsumeInbox(item.id)}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Charger
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SECTION: ZIP TOOLKIT */}
      {section === 'zip' && (
        <ZipInspectorView
          onSendFilesToQueue={(files) => void addFilesToQueue(files)}
          notify={notify}
        />
      )}

      {/* SECTION: MP3 ID3 TAGS STUDIO */}
      {section === 'audio-tags' && (
        <Id3EditorView
          initialFiles={pendingId3Files}
          onConsumeInitialFiles={() => setPendingId3Files([])}
          notify={notify}
        />
      )}

      {/* SECTION: PROFILES & RECIPES */}
      {section === 'profiles' && (
        <div className="max-w-5xl mx-auto space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[var(--sk-ink)]">
                Recettes du quotidien & profils enregistrés
              </h2>
              <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                Appliquez un jeu de réglages éprouvé en un clic ou sauvegardez vos propres habitudes de conversion.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSavingProfileOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] cursor-pointer whitespace-nowrap"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              Enregistrer les réglages actuels
            </button>
          </div>

          {savingProfileOpen && (
            <div className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[var(--sk-ink)]">
                    Nom du profil
                  </span>
                  <input
                    type="text"
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder="ex. Photos blog 1400 px WebP"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="block text-xs font-medium text-[var(--sk-ink)]">
                    Description courte
                  </span>
                  <input
                    type="text"
                    value={newProfileDesc}
                    onChange={(e) => setNewProfileDesc(e.target.value)}
                    placeholder="ex. WebP < 250 Ko + slug sans accents"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setSavingProfileOpen(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={() => void handleSaveCustomProfile()}
                  disabled={!newProfileName.trim()}
                  className="px-4 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] disabled:opacity-50 cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </div>
          )}

          {customProfiles.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-sm font-semibold text-[var(--sk-ink)]">Mes profils locaux</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {customProfiles.map((prof) => {
                  const isActive = activeProfileId === prof.id;
                  return (
                    <div
                      key={prof.id}
                      className={`rounded-xl border p-4 bg-[var(--sk-surface)] flex flex-col justify-between gap-3 transition-colors ${
                        isActive ? 'border-[#2B7A57]' : 'border-[var(--sk-border)]'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs text-[var(--sk-muted)]">{prof.tag}</span>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCustomProfile(prof.id)}
                            aria-label={`Supprimer ${prof.name}`}
                            className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <h4 className="text-sm font-semibold text-[var(--sk-ink)]">{prof.name}</h4>
                        <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                          {prof.description}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => applyProfile(prof)}
                        className="w-full py-2 rounded-lg text-xs font-medium border border-[var(--sk-border-strong)] hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] cursor-pointer transition-colors"
                      >
                        {isActive ? 'Profil actif' : 'Appliquer ce profil'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          <section className="space-y-3">
            <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
              Situations du quotidien
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {BUILTIN_PROFILES.map((prof) => {
                const isActive = activeProfileId === prof.id;
                return (
                  <div
                    key={prof.id}
                    className={`rounded-xl border p-4 bg-[var(--sk-surface)] flex flex-col justify-between gap-3 transition-colors ${
                      isActive ? 'border-[#2B7A57]' : 'border-[var(--sk-border)]'
                    }`}
                  >
                    <div className="space-y-1">
                      <span className="text-xs text-[#2B7A57] font-medium">{prof.tag}</span>
                      <h4 className="text-sm font-semibold text-[var(--sk-ink)]">{prof.name}</h4>
                      <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                        {prof.description}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => applyProfile(prof)}
                      className={`w-full py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#2B7A57] text-white'
                          : 'border border-[var(--sk-border-strong)] hover:bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                      }`}
                    >
                      {isActive ? 'Recette active' : 'Appliquer'}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* SECTION: MAIN CONVERSION QUEUE */}
      {section === 'queue' && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            if (!isDragging) setIsDragging(true);
          }}
          onDragLeave={(e) => {
            if (e.currentTarget === e.target) setIsDragging(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = Array.from(e.dataTransfer.files ?? []);
            if (dropped.length > 0) void addFilesToQueue(dropped);
          }}
          className="max-w-6xl mx-auto space-y-6"
        >
          {inboxItems.length > 0 && (
            <div className="rounded-xl border border-[#2B7A57]/40 bg-[var(--sk-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-[var(--sk-ink)]">
                <Inbox className="w-4 h-4 text-[#2B7A57] shrink-0" />
                <span>
                  {inboxItems.length} fichier{inboxItems.length > 1 ? 's' : ''} en attente dans la
                  boîte de réception Skouar.
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleConsumeInbox()}
                className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] cursor-pointer whitespace-nowrap"
              >
                Importer dans la file
              </button>
            </div>
          )}

          {queue.length === 0 ? (
            <div className="space-y-8">
              <div
                className={`rounded-2xl border-2 border-dashed px-6 py-12 text-center transition-colors ${
                  isDragging
                    ? 'border-[#2B7A57] bg-[#2B7A57]/6'
                    : 'border-[var(--sk-border-strong)] bg-[var(--sk-surface)]'
                }`}
              >
                <div className="w-12 h-12 rounded-xl bg-[#2B7A57]/12 text-[#2B7A57] mx-auto flex items-center justify-center mb-4">
                  <Upload className="w-6 h-6" strokeWidth={1.75} />
                </div>
                <h2 className="text-xl font-semibold tracking-tight text-[var(--sk-ink)] text-balance">
                  Déposez vos fichiers à convertir, compresser ou nettoyer
                </h2>
                <p className="text-xs text-[var(--sk-muted)] mt-2 max-w-2xl mx-auto leading-relaxed">
                  Traitement 100 % local par lots · Photos &amp; HEIC iPhone (WebP, JPEG, PNG, SVG
                  vectorisé, pack d’icônes, GIF, agrandissement ×2–×4, recadrage série) · PDF
                  (compression &lt; 2 Mo, filigrane en lot, dossier mixte) · Vidéo (extraction MP3,
                  captures, GIF) · Word &amp; Excel (.docx, .xlsx) · Audio MP3 &amp; Tags ID3.
                </p>

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-semibold text-white bg-[#2B7A57] hover:bg-[#236548] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Upload className="w-4 h-4" />
                    Sélectionner des fichiers
                  </button>
                  <button
                    type="button"
                    onClick={() => setMixedPdfOpen(true)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium border border-[var(--sk-border-strong)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Layers className="w-3.5 h-3.5 text-[#2B7A57]" />
                    Assembler un dossier PDF
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleLoadDemoFiles()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-medium border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#2B7A57]" />
                    3 fichiers démo
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                    Situations du quotidien
                  </h3>
                  <button
                    type="button"
                    onClick={() => setActiveSectionId('profiles')}
                    className="text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                  >
                    Voir tous les profils
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {BUILTIN_PROFILES.map((prof) => {
                    const active = activeProfileId === prof.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => applyProfile(prof)}
                        className={`text-left rounded-xl border p-4 bg-[var(--sk-surface)] hover:border-[#2B7A57] transition-colors cursor-pointer space-y-1 ${
                          active ? 'border-[#2B7A57]' : 'border-[var(--sk-border)]'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-[#2B7A57]">{prof.tag}</span>
                          {active && (
                            <span className="text-[11px] font-medium text-[var(--sk-muted)]">
                              Actif
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-semibold text-[var(--sk-ink)]">{prof.name}</p>
                        <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                          {prof.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Batch Toolbar & Contextual Settings */}
              <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 md:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--sk-border-strong)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                    >
                      <Upload className="w-3.5 h-3.5" />
                      Ajouter
                    </button>

                    <select
                      value={activeProfileId ?? ''}
                      onChange={(e) => {
                        const found = [...BUILTIN_PROFILES, ...customProfiles].find(
                          (p) => p.id === e.target.value,
                        );
                        if (found) applyProfile(found);
                      }}
                      aria-label="Appliquer une recette rapide"
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] cursor-pointer max-w-[230px]"
                    >
                      <option value="">Recette rapide…</option>
                      <optgroup label="Situations du quotidien">
                        {BUILTIN_PROFILES.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </optgroup>
                      {customProfiles.length > 0 && (
                        <optgroup label="Mes profils">
                          {customProfiles.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </select>

                    <button
                      type="button"
                      onClick={() => setShowRenameBar((v) => !v)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        showRenameBar || renameConfig.enabled
                          ? 'border-[#2B7A57] text-[#2B7A57] bg-[#2B7A57]/8'
                          : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                      }`}
                    >
                      <Tag className="w-3.5 h-3.5" />
                      Renommer en série
                    </button>

                    {batchStats.pdfOrImgCount >= 2 && (
                      <button
                        type="button"
                        onClick={() => setMixedPdfOpen(true)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#2B7A57]" />
                        Dossier mixte → 1 PDF ({batchStats.pdfOrImgCount})
                      </button>
                    )}

                    {batchStats.imageCount >= 2 && (
                      <button
                        type="button"
                        onClick={() => void handleBuildAnimatedGif()}
                        disabled={isBuildingGif}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                      >
                        <Film className="w-3.5 h-3.5 text-[#2B7A57]" />
                        {isBuildingGif ? 'Encodage GIF…' : `Créer un GIF (${batchStats.imageCount})`}
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {batchStats.doneCount >= 2 && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadAllZip()}
                        disabled={isPackingZip}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium border border-[#2B7A57] text-[#2B7A57] hover:bg-[#2B7A57]/10 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Archive className="w-3.5 h-3.5" />
                        {isPackingZip
                          ? 'Archivage…'
                          : `Tout télécharger en ZIP (${batchStats.doneCount})`}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={handleClearQueue}
                      className="px-2.5 py-1.5 rounded-lg text-xs text-[var(--sk-muted)] hover:text-red-600 cursor-pointer whitespace-nowrap"
                    >
                      Vider la file
                    </button>
                  </div>
                </div>

                {/* Contextual Settings Strip */}
                <div className="border-t border-[var(--sk-border)] pt-4 space-y-4">
                  {/* IMAGE OPTIONS */}
                  {categoriesPresent.has('image') && (
                    <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                      <span className="text-xs font-semibold text-[var(--sk-ink)] w-full sm:w-auto sm:min-w-[68px] pb-1">
                        Images
                      </span>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                          Qualité · {Math.round(options.quality * 100)} %
                        </span>
                        <input
                          type="range"
                          min={25}
                          max={100}
                          value={Math.round(options.quality * 100)}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              quality: Number(e.target.value) / 100,
                              targetSizeKb: null,
                            }))
                          }
                          className="w-24 accent-[#2B7A57] cursor-pointer"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Taille cible
                        </span>
                        <select
                          value={options.targetSizeKb ?? ''}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              targetSizeKb: e.target.value ? Number(e.target.value) : null,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value="">Libre</option>
                          <option value="150">&lt; 150 Ko</option>
                          <option value="300">&lt; 300 Ko</option>
                          <option value="500">&lt; 500 Ko</option>
                          <option value="1000">&lt; 1 Mo</option>
                          <option value="2000">&lt; 2 Mo</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Dimensions / Agrandissement
                        </span>
                        <select
                          value={
                            options.scaleMode === 'upscale'
                              ? `up-${options.upscaleFactor}`
                              : options.scaleMode === 'max-dim' && options.maxDimension
                                ? `max-${options.maxDimension}`
                                : 'orig'
                          }
                          onChange={(e) => {
                            const v = e.target.value;
                            if (v === 'orig') {
                              setOptions((o) => ({
                                ...o,
                                scaleMode: 'original',
                                maxDimension: null,
                              }));
                            } else if (v.startsWith('up-')) {
                              const f = Number(v.slice(3)) as 1.5 | 2 | 3 | 4;
                              setOptions((o) => ({
                                ...o,
                                scaleMode: 'upscale',
                                upscaleFactor: f,
                                maxDimension: null,
                              }));
                            } else if (v.startsWith('max-')) {
                              const m = Number(v.slice(4));
                              setOptions((o) => ({
                                ...o,
                                scaleMode: 'max-dim',
                                maxDimension: m,
                              }));
                            }
                          }}
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value="orig">Taille d’origine</option>
                          <optgroup label="Agrandir (HD)">
                            <option value="up-1.5">Agrandir ×1,5</option>
                            <option value="up-2">Agrandir ×2</option>
                            <option value="up-3">Agrandir ×3</option>
                            <option value="up-4">Agrandir ×4</option>
                          </optgroup>
                          <optgroup label="Réduire (côté max)">
                            <option value="max-1200">Max 1200 px</option>
                            <option value="max-1600">Max 1600 px</option>
                            <option value="max-1920">Max 1920 px (Full HD)</option>
                          </optgroup>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Recadrage en série
                        </span>
                        <select
                          value={options.aspectCrop}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              aspectCrop: e.target.value as AspectCropPreset,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value="none">Aucun</option>
                          <option value="1:1">Carré (1:1)</option>
                          <option value="16:9">Écran large (16:9)</option>
                          <option value="4:3">Classique (4:3)</option>
                          <option value="3:2">Photo (3:2)</option>
                          <option value="9:16">Vertical (9:16)</option>
                          <option value="banner">Bannière (3:1)</option>
                        </select>
                      </label>

                      {hasSvgTarget && (
                        <>
                          <label className="space-y-1">
                            <span className="block text-[11px] text-[var(--sk-muted)]">
                              Teintes SVG
                            </span>
                            <select
                              value={options.svgColors}
                              onChange={(e) =>
                                setOptions((o) => ({
                                  ...o,
                                  svgColors: Number(e.target.value) as 2 | 4 | 8 | 16,
                                }))
                              }
                              className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                            >
                              <option value={2}>2 (Logo N&amp;B)</option>
                              <option value={4}>4 couleurs</option>
                              <option value={8}>8 couleurs</option>
                              <option value={16}>16 couleurs</option>
                            </select>
                          </label>
                          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--sk-ink)] pb-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={options.svgRemoveWhiteBg}
                              onChange={(e) =>
                                setOptions((o) => ({ ...o, svgRemoveWhiteBg: e.target.checked }))
                              }
                              className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                            />
                            Retirer fond blanc (SVG)
                          </label>
                        </>
                      )}

                      {options.scaleMode === 'upscale' && (
                        <label className="inline-flex items-center gap-1.5 text-xs text-[var(--sk-ink)] pb-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={options.sharpenOnUpscale}
                            onChange={(e) =>
                              setOptions((o) => ({ ...o, sharpenOnUpscale: e.target.checked }))
                            }
                            className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                          />
                          Netteté douce
                        </label>
                      )}

                      <label className="inline-flex items-center gap-1.5 text-xs text-[var(--sk-ink)] pb-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={options.stripMetadata}
                          onChange={(e) =>
                            setOptions((o) => ({ ...o, stripMetadata: e.target.checked }))
                          }
                          className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                        />
                        Nettoyer métadonnées (EXIF, GPS, IA/C2PA)
                      </label>
                    </div>
                  )}

                  {/* PDF OPTIONS */}
                  {categoriesPresent.has('pdf') && (
                    <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                      <span className="text-xs font-semibold text-[var(--sk-ink)] w-full sm:w-auto sm:min-w-[68px] pb-1">
                        PDF
                      </span>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Définition (DPI)
                        </span>
                        <select
                          value={options.pdfDpi}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              pdfDpi: Number(e.target.value) as 96 | 144 | 200,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value={96}>96 DPI (ultra léger)</option>
                          <option value={144}>144 DPI (équilibré)</option>
                          <option value={200}>200 DPI (net pour impression)</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Plafond poids PDF
                        </span>
                        <select
                          value={options.pdfTargetKb ?? ''}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              pdfTargetKb: e.target.value ? Number(e.target.value) : null,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value="">Libre</option>
                          <option value="950">&lt; 1 Mo</option>
                          <option value="1900">&lt; 2 Mo (dossier administratif)</option>
                          <option value="4800">&lt; 5 Mo</option>
                        </select>
                      </label>
                    </div>
                  )}

                  {/* BATCH SECURITY WATERMARK (Images & PDF) */}
                  {(categoriesPresent.has('image') || categoriesPresent.has('pdf')) && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 pt-2 border-t border-[var(--sk-border)]/70">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--sk-ink)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={options.watermarkEnabled}
                          onChange={(e) =>
                            setOptions((o) => ({ ...o, watermarkEnabled: e.target.checked }))
                          }
                          className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                        />
                        Filigrane de sécurité en lot
                      </label>

                      {options.watermarkEnabled && (
                        <>
                          <input
                            type="text"
                            value={options.watermarkText}
                            onChange={(e) =>
                              setOptions((o) => ({ ...o, watermarkText: e.target.value }))
                            }
                            placeholder="ex. COPIE DESTINÉE UNIQUEMENT AU DOSSIER"
                            className="flex-1 min-w-[210px] max-w-sm px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#2B7A57]"
                          />
                          <select
                            value={options.watermarkStyle}
                            onChange={(e) =>
                              setOptions((o) => ({
                                ...o,
                                watermarkStyle: e.target.value as 'diagonal' | 'tiled',
                              }))
                            }
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                          >
                            <option value="tiled">Motif répété (anti-fraude)</option>
                            <option value="diagonal">Diagonal centré</option>
                          </select>
                          <label className="inline-flex items-center gap-1.5 text-xs text-[var(--sk-muted)] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={options.watermarkIncludeDate}
                              onChange={(e) =>
                                setOptions((o) => ({
                                  ...o,
                                  watermarkIncludeDate: e.target.checked,
                                }))
                              }
                              className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                            />
                            Date du jour
                          </label>
                        </>
                      )}
                    </div>
                  )}

                  {/* VIDEO OPTIONS */}
                  {categoriesPresent.has('video') && (
                    <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                      <span className="text-xs font-semibold text-[var(--sk-ink)] w-full sm:w-auto sm:min-w-[68px] pb-1">
                        Vidéo
                      </span>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Captures clés
                        </span>
                        <select
                          value={options.videoFrameCount}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              videoFrameCount: Number(e.target.value) as 6 | 12 | 20,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value={6}>6 captures</option>
                          <option value={12}>12 captures</option>
                          <option value={20}>20 captures</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Cadence GIF
                        </span>
                        <select
                          value={options.gifFps}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              gifFps: Number(e.target.value) as 4 | 6 | 8 | 10,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value={4}>4 images / s</option>
                          <option value={6}>6 images / s</option>
                          <option value={8}>8 images / s</option>
                          <option value={10}>10 images / s</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Largeur GIF
                        </span>
                        <select
                          value={options.gifWidth}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              gifWidth: Number(e.target.value) as 360 | 480 | 640,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value={360}>360 px (léger)</option>
                          <option value={480}>480 px (équilibré)</option>
                          <option value={640}>640 px (net)</option>
                        </select>
                      </label>
                    </div>
                  )}

                  {/* AUDIO OPTIONS (shown for audio files OR video->MP3/WAV) */}
                  {(categoriesPresent.has('audio') || hasVideoAudioTarget) && (
                    <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                      <span className="text-xs font-semibold text-[var(--sk-ink)] w-full sm:w-auto sm:min-w-[68px] pb-1">
                        Audio
                      </span>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Débit MP3 / Opus
                        </span>
                        <select
                          value={options.audioBitrateKbps}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              audioBitrateKbps: Number(e.target.value) as 64 | 96 | 128 | 192 | 256,
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value={64}>64 kbps (voix compacte)</option>
                          <option value={96}>96 kbps (podcast / mémo)</option>
                          <option value={128}>128 kbps (standard)</option>
                          <option value={192}>192 kbps (haute qualité)</option>
                          <option value={256}>256 kbps (musique riche)</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">Canaux</span>
                        <select
                          value={options.audioChannels}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              audioChannels: e.target.value as 'original' | 'mono',
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value="original">Conserver (stéréo/mono)</option>
                          <option value="mono">Mono (divise le poids)</option>
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Fréquence
                        </span>
                        <select
                          value={String(options.audioSampleRate)}
                          onChange={(e) =>
                            setOptions((o) => ({
                              ...o,
                              audioSampleRate:
                                e.target.value === 'original'
                                  ? 'original'
                                  : (Number(e.target.value) as 22050 | 44100),
                            }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value="original">Origine</option>
                          <option value="22050">22 kHz (voix légère)</option>
                          <option value="44100">44,1 kHz (CD)</option>
                        </select>
                      </label>

                      <label className="inline-flex items-center gap-1.5 text-xs text-[var(--sk-ink)] pb-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={options.audioNormalize}
                          onChange={(e) =>
                            setOptions((o) => ({ ...o, audioNormalize: e.target.checked }))
                          }
                          className="accent-[#2B7A57] w-3.5 h-3.5 cursor-pointer"
                        />
                        Normaliser le volume
                      </label>
                    </div>
                  )}

                  {/* DATA OPTIONS */}
                  {categoriesPresent.has('data') && (
                    <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                      <span className="text-xs font-semibold text-[var(--sk-ink)] w-full sm:w-auto sm:min-w-[68px] pb-1">
                        Données
                      </span>
                      <label className="space-y-1">
                        <span className="block text-[11px] text-[var(--sk-muted)]">
                          Séparateur CSV de sortie
                        </span>
                        <select
                          value={options.csvDelimiter}
                          onChange={(e) =>
                            setOptions((o) => ({ ...o, csvDelimiter: e.target.value as ';' | ',' }))
                          }
                          className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
                        >
                          <option value=";">Point-virgule « ; » (Excel France)</option>
                          <option value=",">Virgule « , » (standard international)</option>
                        </select>
                      </label>
                    </div>
                  )}
                </div>

                {showRenameBar && (
                  <BatchRenameBar
                    config={renameConfig}
                    onChange={setRenameConfig}
                    sampleItems={queue}
                  />
                )}
              </div>

              {batchStats.doneCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 px-1 text-xs text-[var(--sk-muted)] font-mono-tabular">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="text-[var(--sk-ink)] font-semibold">
                      {batchStats.doneCount} / {queue.length} converti
                      {batchStats.doneCount > 1 ? 's' : ''}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {formatBytes(batchStats.totalIn)} → {formatBytes(batchStats.totalOut)}
                    </span>
                    {batchStats.saved > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {formatBytes(batchStats.saved)} économisés (−{batchStats.pct} %)
                        </span>
                      </>
                    )}
                    {batchStats.strippedTotal > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          {batchStats.strippedTotal} métadonnée
                          {batchStats.strippedTotal > 1 ? 's' : ''} retirée
                          {batchStats.strippedTotal > 1 ? 's' : ''}
                        </span>
                      </>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveSectionId('profiles');
                      setSavingProfileOpen(true);
                    }}
                    className="text-xs font-sans font-medium text-[#2B7A57] hover:underline cursor-pointer"
                  >
                    Enregistrer ces réglages en profil
                  </button>
                </div>
              )}

              {/* QUEUE ROWS */}
              <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] divide-y divide-[var(--sk-border)] overflow-hidden">
                {queue.map((item) => {
                  const allowed = getAllowedTargetsForCategory(item.category, item.detectedExt);
                  const sameCatCount = queue.filter((q) => q.category === item.category).length;
                  const savedBytes = item.output ? item.originalSize - item.output.size : 0;
                  const savedPct =
                    item.output && item.originalSize > 0
                      ? Math.round((savedBytes / item.originalSize) * 100)
                      : 0;
                  const skouarDest = item.output
                    ? getSuggestedSkouarApp(item.output.mimeType, item.output.filename)
                    : null;
                  const canEditId3Original = item.detectedExt === 'mp3';
                  const canEditId3Output = Boolean(
                    item.output && item.output.filename.toLowerCase().endsWith('.mp3'),
                  );

                  return (
                    <div
                      key={item.id}
                      className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-[var(--sk-surface-muted)]/30 transition-colors"
                    >
                      <div className="flex items-start gap-3.5 min-w-0 flex-1">
                        <div className="w-12 h-12 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] flex items-center justify-center overflow-hidden shrink-0">
                          {item.previewUrl ? (
                            <img
                              src={item.previewUrl}
                              alt=""
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <CategoryGlyph category={item.category} />
                          )}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                            {item.originalName}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--sk-muted)] font-mono-tabular">
                            <span className="font-medium text-[var(--sk-ink)]">
                              {item.detectedFormat}
                            </span>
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
                            {item.pageCount && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {item.pageCount} page{item.pageCount > 1 ? 's' : ''}
                                </span>
                              </>
                            )}
                            {item.durationSec && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{formatDuration(item.durationSec)}</span>
                              </>
                            )}
                            {(item.category === 'image' || item.category === 'pdf') && (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setInspectModal({ itemId: item.id, tab: 'metadata' })
                                  }
                                  className={`font-sans inline-flex items-center gap-1 hover:underline cursor-pointer ${
                                    item.metadata.hasAiMarkers || item.metadata.hasGps
                                      ? 'text-amber-700 dark:text-amber-400 font-medium'
                                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                                  }`}
                                >
                                  <ShieldCheck className="w-3 h-3" />
                                  {item.metadata.entries.length > 0
                                    ? `${item.metadata.entries.length} métadonnée${item.metadata.entries.length > 1 ? 's' : ''}${
                                        item.metadata.hasAiMarkers
                                          ? ' (IA/C2PA)'
                                          : item.metadata.hasGps
                                            ? ' (GPS)'
                                            : ''
                                      }`
                                    : 'En-tête propre'}
                                </button>
                              </>
                            )}
                            {canEditId3Original && (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() => handleSendMp3ToId3Studio(item.file)}
                                  className="font-sans inline-flex items-center gap-1 text-[#2B7A57] hover:underline cursor-pointer"
                                >
                                  <Music className="w-3 h-3" />
                                  Tags ID3
                                </button>
                              </>
                            )}
                          </div>

                          {item.extensionMismatch && (
                            <p className="text-xs text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                Format réel détecté : {item.detectedFormat} (l’extension du nom de
                                fichier ne correspondait pas).
                              </span>
                            </p>
                          )}

                          {item.status === 'processing' && (
                            <div className="pt-1 space-y-1 max-w-md">
                              <div className="h-1.5 rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
                                <div
                                  className="h-full bg-[#2B7A57] transition-all duration-150"
                                  style={{ width: `${Math.max(8, item.progress)}%` }}
                                />
                              </div>
                              <p className="text-[11px] text-[var(--sk-muted)]">
                                {item.progressLabel ?? 'Traitement en cours…'}
                              </p>
                            </div>
                          )}

                          {item.status === 'done' && item.output && (
                            <div className="pt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono-tabular">
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#2B7A57] shrink-0" />
                              <span className="font-medium text-[var(--sk-ink)] truncate max-w-[260px]">
                                {item.output.filename}
                              </span>
                              <span aria-hidden="true" className="text-[var(--sk-muted)]">
                                ·
                              </span>
                              <span className="text-[var(--sk-ink)]">
                                {formatBytes(item.output.size)}
                              </span>
                              <span
                                className={
                                  savedBytes >= 0
                                    ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                                    : 'text-[var(--sk-muted)]'
                                }
                              >
                                {savedBytes >= 0 ? `−${savedPct} %` : `+${Math.abs(savedPct)} %`}
                              </span>
                              {item.output.notes && (
                                <>
                                  <span aria-hidden="true" className="text-[var(--sk-muted)]">
                                    ·
                                  </span>
                                  <span className="font-sans text-[var(--sk-muted)]">
                                    {item.output.notes}
                                  </span>
                                </>
                              )}
                            </div>
                          )}

                          {item.warning && (
                            <p className="text-xs text-amber-700 dark:text-amber-400 flex items-start gap-1.5 pt-0.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{item.warning}</span>
                            </p>
                          )}

                          {item.status === 'error' && item.error && (
                            <p className="text-xs text-red-600 dark:text-red-400 flex items-start gap-1.5 pt-0.5">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{item.error}</span>
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right Actions */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <div className="flex items-center gap-1.5">
                          <select
                            value={item.targetFormat}
                            onChange={(e) => {
                              const nextTarget = e.target.value as TargetFormat;
                              setQueue((prev) =>
                                prev.map((q) =>
                                  q.id === item.id
                                    ? { ...q, targetFormat: nextTarget, status: 'idle' }
                                    : q,
                                ),
                              );
                            }}
                            aria-label={`Format de sortie pour ${item.originalName}`}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] cursor-pointer"
                          >
                            {allowed.map((t) => (
                              <option key={t} value={t}>
                                → {TARGET_LABELS[t]}
                              </option>
                            ))}
                          </select>

                          {sameCatCount > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleApplyTargetToCategory(item.category, item.targetFormat)
                              }
                              title={`Appliquer ce format à tous les fichiers ${CATEGORY_LABELS[item.category]}`}
                              className="px-2 py-1.5 rounded-lg text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                            >
                              Tous
                            </button>
                          )}
                        </div>

                        {item.status === 'done' && item.output ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {(item.output.mimeType.startsWith('image/') ||
                              item.output.textPreview) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setInspectModal({
                                    itemId: item.id,
                                    tab:
                                      item.category === 'image' &&
                                      item.output?.mimeType.startsWith('image/')
                                        ? 'compare'
                                        : 'text',
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                              >
                                {item.category === 'image' &&
                                item.output.mimeType.startsWith('image/') ? (
                                  <SlidersHorizontal className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                                {item.category === 'image' &&
                                item.output.mimeType.startsWith('image/')
                                  ? 'Avant / Après'
                                  : 'Aperçu'}
                              </button>
                            )}

                            {canEditId3Output && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleSendMp3ToId3Studio(
                                    new File([item.output!.blob], item.output!.filename, {
                                      type: 'audio/mpeg',
                                    }),
                                  )
                                }
                                title="Éditer les tags ID3 de ce MP3"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                              >
                                <Music className="w-3.5 h-3.5 text-[#2B7A57]" />
                                Tags ID3
                              </button>
                            )}

                            {skouarDest && (
                              <button
                                type="button"
                                onClick={() => {
                                  const outFile = new File(
                                    [item.output!.blob],
                                    item.output!.filename,
                                    { type: item.output!.mimeType },
                                  );
                                  routeFileToApp(outFile, skouarDest.appId, 'presse');
                                }}
                                title={skouarDest.label}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                              >
                                <Send className="w-3.5 h-3.5 text-[#2B7A57]" />
                                {skouarDest.label.replace(
                                  /^(Ouvrir dans |Envoyer vers |Retoucher dans |Monter dans )/,
                                  '',
                                )}
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() =>
                                triggerBlobDownload(item.output!.blob, item.output!.filename)
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-[#2B7A57] hover:bg-[#236548] cursor-pointer whitespace-nowrap"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Enregistrer
                            </button>

                            <button
                              type="button"
                              onClick={() => void handleConvertOne(item.id)}
                              title="Reconvertir avec les réglages actuels"
                              aria-label="Reconvertir"
                              className="p-1.5 rounded-lg text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void handleConvertOne(item.id)}
                            disabled={item.status === 'processing' || isBatchRunning}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium border border-[#2B7A57] text-[#2B7A57] hover:bg-[#2B7A57]/10 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            {item.status === 'processing' ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Play className="w-3.5 h-3.5" />
                            )}
                            Convertir
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          aria-label={`Retirer ${item.originalName}`}
                          className="p-1.5 rounded-lg text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-xl border border-dashed px-4 py-4 text-center text-xs text-[var(--sk-muted)] cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[#2B7A57] bg-[#2B7A57]/6 text-[var(--sk-ink)]'
                    : 'border-[var(--sk-border)] hover:border-[var(--sk-border-strong)] hover:text-[var(--sk-ink)]'
                }`}
              >
                Glissez d’autres fichiers n’importe où sur cette page ou cliquez ici pour compléter le lot.
              </div>
            </div>
          )}
        </div>
      )}

      {inspectedItem && inspectModal && (
        <CompareModal
          item={inspectedItem}
          initialTab={inspectModal.tab}
          stripMetadataEnabled={options.stripMetadata}
          onClose={() => setInspectModal(null)}
        />
      )}

      {mixedPdfOpen && (
        <MixedPdfModal
          initialQueueItems={queue}
          baseOptions={options}
          onClose={() => setMixedPdfOpen(false)}
          onSendToMarge={(file) => routeFileToApp(file, 'marge', 'presse')}
          notify={notify}
        />
      )}
    </AppShell>
  );
}
