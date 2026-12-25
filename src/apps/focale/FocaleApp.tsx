import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import {
  Check,
  Columns2,
  Copy,
  Download,
  Frame,
  GalleryHorizontalEnd,
  Images,
  Inbox,
  Layers,
  LayoutGrid,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem, sendToAppInbox } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { CompareModal } from './CompareModal';
import { CompositionStudioView } from './CompositionStudioView';
import {
  ExportPhotoModal,
  FramesStudioView,
  PanoramicStudioView,
} from './FramesAndPanoViews';
import { FusionStudioView } from './FusionStudioView';
import { loadImageFromBlob } from './photoEngine';
import { RetouchStudioView } from './RetouchStudioView';
import { StylizeStudioView } from './StylizeStudioView';
import {
  deleteFocalePhoto,
  formatBytes,
  ingestPhotoBlob,
  loadFocalePhotos,
  loadPhotoOriginalBlob,
  saveFocalePhoto,
} from './storage';
import type {
  FocalePhoto,
  FocaleSectionId,
  FrameConfig,
  PhotoAdjustments,
  StylizeConfig,
} from './types';

interface CopiedLook {
  sourceId: string;
  sourceName: string;
  adjustments: Partial<PhotoAdjustments>;
  frame: FrameConfig;
  stylize?: StylizeConfig;
}

export default function FocaleApp() {
  const app = getAppById('focale');
  const {
    activeSectionId,
    setActiveSectionId,
    openApp,
    recordRecent,
    getInboxForApp,
    notify,
    pendingLaunchMeta,
    clearPendingLaunchMeta,
  } = useSuite();

  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [photos, setPhotos] = useState<FocalePhoto[]>([]);
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);
  const [loadedImageEl, setLoadedImageEl] = useState<HTMLImageElement | null>(null);
  const [imageLoading, setImageLoading] = useState(false);

  const [searchQuery, setSearchQuery] = useState('');
  const [dragOver, setDragOver] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Batch Copy / Paste Look across multiple photos
  const [copiedLook, setCopiedLook] = useState<CopiedLook | null>(null);
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [includeFrameInBatch, setIncludeFrameInBatch] = useState<boolean>(true);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSavesRef = useRef<Map<string, FocalePhoto>>(new Map());
  const saveTimerRef = useRef<number | null>(null);

  const flushPendingSaves = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (pendingSavesRef.current.size === 0) return;
    const batch = Array.from(pendingSavesRef.current.values());
    pendingSavesRef.current.clear();
    batch.forEach((p) => {
      void saveFocalePhoto(p);
    });
  }, []);

  const scheduleSavePhoto = useCallback(
    (photo: FocalePhoto) => {
      pendingSavesRef.current.set(photo.id, photo);
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = window.setTimeout(() => {
        flushPendingSaves();
      }, 350);
    },
    [flushPendingSaves],
  );

  useEffect(() => {
    return () => {
      flushPendingSaves();
    };
  }, [flushPendingSaves]);

  // Initial load from IndexedDB
  useEffect(() => {
    let active = true;
    void loadFocalePhotos()
      .then((list) => {
        if (!active) return;
        setPhotos(list);
        setActivePhotoId(list[0]?.id ?? null);
        setLoading(false);
      })
      .catch(() => {
        if (active) {
          setLoading(false);
          notify('Impossible de charger votre photothèque locale.', 'error');
        }
      });
    return () => {
      active = false;
    };
  }, [notify]);

  const currentSection: FocaleSectionId | '__inbox' =
    activeSectionId === 'retouch' ||
    activeSectionId === 'stylize' ||
    activeSectionId === 'frames' ||
    activeSectionId === 'compositions' ||
    activeSectionId === 'fusion' ||
    activeSectionId === 'panoramic' ||
    activeSectionId === '__inbox'
      ? activeSectionId
      : 'library';

  const activePhoto = useMemo(
    () => photos.find((p) => p.id === activePhotoId) ?? photos[0] ?? null,
    [photos, activePhotoId],
  );

  // Decode full-resolution HTMLImageElement for active photo
  useEffect(() => {
    if (!activePhoto) {
      setLoadedImageEl(null);
      return;
    }
    let alive = true;
    setImageLoading(true);
    void loadPhotoOriginalBlob(activePhoto.blobId)
      .then((blob) => {
        if (!alive || !blob) return null;
        return loadImageFromBlob(blob);
      })
      .then((img) => {
        if (!alive) return;
        setLoadedImageEl(img);
        setImageLoading(false);
      })
      .catch(() => {
        if (alive) {
          setLoadedImageEl(null);
          setImageLoading(false);
        }
      });
    return () => {
      alive = false;
    };
  }, [activePhoto?.id, activePhoto?.blobId]);

  const updateActivePhoto = useCallback(
    (updater: (prev: FocalePhoto) => FocalePhoto) => {
      if (!activePhoto) return;
      const targetId = activePhoto.id;
      const now = Date.now();
      setPhotos((prev) =>
        prev.map((item) => {
          if (item.id !== targetId) return item;
          const next = { ...updater(item), updatedAt: now };
          scheduleSavePhoto(next);
          return next;
        }),
      );
    },
    [activePhoto, scheduleSavePhoto],
  );

  // Handle quick actions & recents
  useEffect(() => {
    if (loading || !pendingLaunchMeta) return;
    const action = pendingLaunchMeta.quickAction;
    const targetPhotoId = pendingLaunchMeta.photoId;

    if (typeof targetPhotoId === 'string') {
      if (photos.some((p) => p.id === targetPhotoId)) {
        setActivePhotoId(targetPhotoId);
        setActiveSectionId('retouch');
      }
      clearPendingLaunchMeta();
      return;
    }

    if (action === 'focale:import') {
      fileInputRef.current?.click();
      clearPendingLaunchMeta();
    } else if (action === 'focale:stylize') {
      setActiveSectionId('stylize');
      clearPendingLaunchMeta();
    } else if (action === 'focale:frames') {
      setActiveSectionId('frames');
      clearPendingLaunchMeta();
    } else if (action === 'focale:compositions') {
      setActiveSectionId('compositions');
      clearPendingLaunchMeta();
    } else if (action === 'focale:fusion') {
      setActiveSectionId('fusion');
      clearPendingLaunchMeta();
    } else if (action === 'focale:panoramic') {
      setActiveSectionId('panoramic');
      clearPendingLaunchMeta();
    }
  }, [loading, pendingLaunchMeta, photos, setActiveSectionId, clearPendingLaunchMeta]);

  // Record active photo in Skouar recents
  useEffect(() => {
    if (!activePhoto) return;
    void recordRecent({
      id: `focale-${activePhoto.id}`,
      appId: 'focale',
      title: activePhoto.name,
      subtitle: `${activePhoto.width} × ${activePhoto.height} px`,
      meta: { photoId: activePhoto.id },
    });
  }, [activePhoto?.id, activePhoto?.name, activePhoto?.width, activePhoto?.height, recordRecent]);

  const handleImportFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) {
      notify('Sélectionnez au moins un fichier image (JPG, PNG, WebP).', 'error');
      return;
    }
    setImporting(true);
    try {
      const imported: FocalePhoto[] = [];
      for (const file of files) {
        const photo = await ingestPhotoBlob(file, file.name);
        imported.push(photo);
      }
      setPhotos((prev) => [...imported, ...prev]);
      if (imported[0]) {
        setActivePhotoId(imported[0].id);
        if (currentSection !== 'compositions' && currentSection !== 'fusion') {
          setActiveSectionId('retouch');
        }
      }
      notify(
        imported.length === 1
          ? `« ${imported[0].name} » importée dans Focale.`
          : `${imported.length} photos importées dans Focale.`,
        'success',
      );
    } catch {
      notify('Impossible d’importer cette image.', 'error');
    } finally {
      setImporting(false);
    }
  };

  const handleFileInputChange = (ev: ChangeEvent<HTMLInputElement>) => {
    const files = ev.target.files;
    if (files && files.length > 0) {
      void handleImportFiles(files);
    }
    ev.target.value = '';
  };

  const handleDrop = (ev: DragEvent<HTMLDivElement>) => {
    ev.preventDefault();
    setDragOver(false);
    if (ev.dataTransfer.files?.length > 0) {
      void handleImportFiles(ev.dataTransfer.files);
    }
  };

  const handleDeletePhoto = (photo: FocalePhoto) => {
    pendingSavesRef.current.delete(photo.id);
    const remaining = photos.filter((p) => p.id !== photo.id);
    setPhotos(remaining);
    void deleteFocalePhoto(photo.id);
    setConfirmDeleteId(null);
    if (activePhotoId === photo.id) {
      setActivePhotoId(remaining[0]?.id ?? null);
    }
    notify(`« ${photo.name} » retirée de la photothèque.`, 'info');
  };

  const handleSendToEsquisse = (blob: Blob, filename: string) => {
    const file = new File([blob], filename, { type: blob.type || 'image/jpeg' });
    sendToAppInbox({
      sourceAppId: 'focale',
      targetAppId: 'esquisse',
      file,
      name: filename,
      note: `Photo retouchée depuis Focale (${filename})`,
    });
    notify('Photo envoyée dans la boîte de réception d’Esquisse.', 'success');
    openApp('esquisse', '__inbox');
  };

  const filteredPhotos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return photos;
    return photos.filter((p) => p.name.toLowerCase().includes(q));
  }, [photos, searchQuery]);

  const inboxItems = getInboxForApp('focale');

  const handleCopyLook = (source: FocalePhoto) => {
    const a = source.adjustments;
    setCopiedLook({
      sourceId: source.id,
      sourceName: source.name,
      adjustments: {
        exposure: a.exposure,
        contrast: a.contrast,
        shadows: a.shadows ?? 0,
        highlights: a.highlights ?? 0,
        saturation: a.saturation,
        warmth: a.warmth,
        clarity: a.clarity,
        vignette: a.vignette,
        grain: a.grain,
        grayscale: a.grayscale,
        sepia: a.sepia,
      },
      frame: { ...source.frame },
      stylize: source.stylize ? { ...source.stylize } : undefined,
    });
    setSelectedBatchIds([]);
    notify(
      `Style de « ${source.name} » copié. Sélectionnez vos photos dans la photothèque pour l’appliquer en lot.`,
      'success',
    );
  };

  const toggleBatchPhoto = (id: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleApplyCopiedLookToBatch = () => {
    if (!copiedLook || selectedBatchIds.length === 0) return;
    const targetSet = new Set(selectedBatchIds);
    const now = Date.now();
    setPhotos((prev) =>
      prev.map((item) => {
        if (!targetSet.has(item.id)) return item;
        const next: FocalePhoto = {
          ...item,
          adjustments: {
            ...item.adjustments,
            ...copiedLook.adjustments,
          },
          stylize: copiedLook.stylize ? { ...copiedLook.stylize } : item.stylize,
          frame: includeFrameInBatch ? { ...copiedLook.frame } : item.frame,
          updatedAt: now,
        };
        void saveFocalePhoto(next);
        return next;
      }),
    );
    const count = selectedBatchIds.length;
    setSelectedBatchIds([]);
    notify(
      `Style appliqué sur ${count} photo${count > 1 ? 's' : ''}.`,
      'success',
    );
  };

  const handleSaveMergedToLibrary = async (blob: Blob, filename: string) => {
    const created = await ingestPhotoBlob(blob, filename);
    setPhotos((prev) => [created, ...prev]);
    setActivePhotoId(created.id);
    notify(`« ${created.name} » enregistrée dans votre photothèque.`, 'success');
  };

  const openPhotoIn = (photoId: string, section: FocaleSectionId) => {
    setActivePhotoId(photoId);
    setActiveSectionId(section);
  };

  return (
    <AppShell
      app={app}
      contextTitle={
        currentSection === 'compositions'
          ? 'Focale · Compositions'
          : currentSection === 'fusion'
            ? 'Focale · Fusion & Double exposition'
            : activePhoto && currentSection !== 'library' && currentSection !== '__inbox'
              ? `Focale · ${activePhoto.name}`
              : undefined
      }
      importLabel="Importer des photos"
      onImportAction={() => fileInputRef.current?.click()}
      headerActions={
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
            <span className="hidden sm:inline">{importing ? 'Import…' : 'Importer'}</span>
          </button>

          {activePhoto &&
            loadedImageEl &&
            currentSection !== 'library' &&
            currentSection !== 'compositions' &&
            currentSection !== 'fusion' &&
            currentSection !== '__inbox' && (
              <button
                type="button"
                onClick={() => setExportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exporter</span>
              </button>
            )}
        </div>
      }
      statusLine={
        <>
          <span>
            {photos.length} photo{photos.length > 1 ? 's' : ''} en photothèque locale
          </span>
          <span>Retouche non destructive · Export sans EXIF/GPS</span>
        </>
      }
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleFileInputChange}
        className="hidden"
      />

      {loading ? (
        <div className="py-16 text-center text-xs text-[var(--sk-muted)]">
          Chargement de votre photothèque Focale…
        </div>
      ) : currentSection === '__inbox' ? (
        /* Exchange Bus Inbox */
        <div className="max-w-3xl mx-auto space-y-4">
          <h2 className="text-base font-semibold text-[var(--sk-ink)]">
            Photos reçues dans Focale ({inboxItems.length})
          </h2>
          {inboxItems.length === 0 ? (
            <div className="p-10 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-2">
              <Inbox className="w-6 h-6 mx-auto text-[var(--sk-muted)]" />
              <p className="text-sm text-[var(--sk-muted)]">
                Aucune image en attente dans la boîte de réception.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {inboxItems.map((item) => (
                <div
                  key={item.id}
                  className="p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--sk-ink)] truncate">{item.name}</p>
                    {item.note && (
                      <p className="text-xs text-[var(--sk-muted)] truncate">{item.note}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const consumed = consumeInboxItem('focale', item.id);
                      if (!consumed) return;
                      const file = new File([consumed.blob], consumed.name, {
                        type: consumed.mimeType,
                      });
                      void handleImportFiles([file]);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#4F5D95] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Ouvrir dans Focale
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : currentSection === 'library' ? (
        /* SECTION 1: MEDIA-FIRST PHOTO LIBRARY */
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          className={`max-w-6xl mx-auto space-y-6 rounded-2xl transition-colors ${
            dragOver ? 'ring-2 ring-[#4F5D95] bg-[#4F5D95]/5 p-2' : ''
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[var(--sk-ink)]">
                Photothèque locale ({photos.length})
              </h2>
              <p className="text-xs text-[var(--sk-muted)]">
                Glissez-déposez vos photos ici ou cliquez sur une image pour la retoucher, l’encadrer ou la découper.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-48">
                <Search className="w-4 h-4 text-[var(--sk-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filtrer par nom…"
                  className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none focus:border-[#4F5D95]"
                />
              </div>
              {photos.length >= 2 && (
                <button
                  type="button"
                  onClick={() => setCompareOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-semibold text-[var(--sk-ink)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Columns2 className="w-3.5 h-3.5 text-[#4F5D95]" />
                  <span>Comparer</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveSectionId('fusion')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-semibold text-[var(--sk-ink)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Layers className="w-3.5 h-3.5 text-[#4F5D95]" />
                <span>Fusion</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSectionId('compositions')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-semibold text-[var(--sk-ink)] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#4F5D95]" />
                <span>Composer</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Importer</span>
              </button>
            </div>
          </div>

          {/* Batch Copy/Apply Look Banner */}
          {copiedLook && (
            <div className="p-3.5 rounded-2xl border border-[#4F5D95]/35 bg-[#4F5D95]/10 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-[var(--sk-ink)]">
                  Style copié depuis « {copiedLook.sourceName} »
                </p>
                <p className="text-[11px] text-[var(--sk-muted)]">
                  Cochez les photos ci-dessous auxquelles vous souhaitez appliquer cette ambiance en 1 clic.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 text-xs text-[var(--sk-ink)] cursor-pointer mr-1">
                  <input
                    type="checkbox"
                    checked={includeFrameInBatch}
                    onChange={(e) => setIncludeFrameInBatch(e.target.checked)}
                    className="accent-[#4F5D95]"
                  />
                  <span>Inclure le cadre</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    const others = filteredPhotos
                      .filter((p) => p.id !== copiedLook.sourceId)
                      .map((p) => p.id);
                    setSelectedBatchIds(
                      selectedBatchIds.length === others.length ? [] : others,
                    );
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
                >
                  {selectedBatchIds.length > 0 ? 'Tout décocher' : 'Tout sélectionner'}
                </button>
                <button
                  type="button"
                  onClick={handleApplyCopiedLookToBatch}
                  disabled={selectedBatchIds.length === 0}
                  className="px-3 py-1.5 rounded-lg bg-[#4F5D95] text-white text-xs font-semibold disabled:opacity-45 cursor-pointer"
                >
                  Appliquer ({selectedBatchIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCopiedLook(null);
                    setSelectedBatchIds([]);
                  }}
                  aria-label="Fermer le style copié"
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {filteredPhotos.length === 0 ? (
            <div className="py-16 rounded-2xl border border-dashed border-[var(--sk-border-strong)] text-center space-y-3">
              <Images className="w-8 h-8 mx-auto text-[var(--sk-muted)]" />
              <p className="text-sm font-medium text-[var(--sk-ink)]">
                {photos.length === 0
                  ? 'Votre photothèque Focale est vide'
                  : 'Aucune photo ne correspond à votre recherche'}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>Importer des photos</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredPhotos.map((p) => {
                const confirming = confirmDeleteId === p.id;
                const isBatchSelected = selectedBatchIds.includes(p.id);
                return (
                  <article
                    key={p.id}
                    className={`group rounded-2xl border bg-[var(--sk-surface)] overflow-hidden flex flex-col justify-between transition-colors ${
                      isBatchSelected
                        ? 'border-[#4F5D95] ring-2 ring-[#4F5D95]/25'
                        : 'border-[var(--sk-border)] hover:border-[var(--sk-border-strong)]'
                    }`}
                  >
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          copiedLook ? toggleBatchPhoto(p.id) : openPhotoIn(p.id, 'retouch')
                        }
                        className="block relative aspect-[4/3] w-full bg-[#141518] overflow-hidden cursor-pointer"
                      >
                        {p.thumbnailDataUrl ? (
                          <img
                            src={p.thumbnailDataUrl}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-xs text-white/60">
                            {p.name}
                          </div>
                        )}
                      </button>

                      {copiedLook && (
                        <button
                          type="button"
                          onClick={() => toggleBatchPhoto(p.id)}
                          aria-label={`Sélectionner ${p.name} pour appliquer le style`}
                          className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-lg border flex items-center justify-center shadow cursor-pointer transition-colors ${
                            isBatchSelected
                              ? 'bg-[#4F5D95] border-[#4F5D95] text-white'
                              : 'bg-black/55 border-white/60 text-transparent hover:bg-black/75'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="p-3.5 space-y-3">
                      <div className="space-y-1">
                        <h3 className="text-sm font-semibold text-[var(--sk-ink)] truncate">
                          {p.name}
                        </h3>
                        <p className="text-[11px] text-[var(--sk-muted)] tabular-nums">
                          {p.width} × {p.height} px · {formatBytes(p.fileSize)}
                          {p.exif.hasGps ? ' · GPS détecté' : ''}
                        </p>
                      </div>

                      {/* Subtle harmonic color bar */}
                      {p.palette.length > 0 && (
                        <div className="flex h-1.5 rounded-full overflow-hidden">
                          {p.palette.map((hex, i) => (
                            <span
                              key={hex + i}
                              className="flex-1"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      )}

                      {/* Direct studio actions */}
                      <div className="pt-2 border-t border-[var(--sk-border)] flex items-center justify-between gap-2">
                        {confirming ? (
                          <div className="flex items-center justify-between w-full gap-2">
                            <span className="text-[11px] text-red-600 dark:text-red-400 font-medium">
                              Supprimer ?
                            </span>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDeletePhoto(p)}
                                className="px-2.5 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Oui
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 rounded-md border border-[var(--sk-border)] text-[11px] cursor-pointer"
                              >
                                Non
                              </button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openPhotoIn(p.id, 'retouch')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#4F5D95]/12 text-[#4F5D95] dark:text-[#A4B3F0] hover:bg-[#4F5D95]/20 text-xs font-semibold cursor-pointer"
                              >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                <span>Retoucher</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openPhotoIn(p.id, 'stylize')}
                                title="Styliser (18 effets artistiques)"
                                aria-label="Styliser cette photo"
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[#4F5D95] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openPhotoIn(p.id, 'frames')}
                                title="Cadres & Finitions"
                                aria-label="Encadrer cette photo"
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                              >
                                <Frame className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openPhotoIn(p.id, 'panoramic')}
                                title="Découpe panoramique"
                                aria-label="Découper cette photo en panorama"
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                              >
                                <GalleryHorizontalEnd className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopyLook(p)}
                                title="Copier le style de cette photo pour l’appliquer à d’autres"
                                aria-label="Copier le style de cette photo"
                                className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[#4F5D95] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              title="Retirer de la photothèque"
                              aria-label="Supprimer cette photo"
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      ) : currentSection === 'compositions' ? (
        <CompositionStudioView
          photos={photos}
          onTriggerImport={() => fileInputRef.current?.click()}
          onSendToEsquisse={handleSendToEsquisse}
          onNotify={notify}
        />
      ) : currentSection === 'fusion' ? (
        <FusionStudioView
          photos={photos}
          onTriggerImport={() => fileInputRef.current?.click()}
          onSaveToLibrary={handleSaveMergedToLibrary}
          onSendToEsquisse={handleSendToEsquisse}
          onNotify={notify}
        />
      ) : !activePhoto ? (
        <div className="py-16 text-center space-y-3">
          <p className="text-sm font-medium text-[var(--sk-ink)]">
            Importez ou sélectionnez d’abord une photo dans votre photothèque.
          </p>
          <button
            type="button"
            onClick={() => setActiveSectionId('library')}
            className="px-4 py-2 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold cursor-pointer"
          >
            Ouvrir la photothèque
          </button>
        </div>
      ) : imageLoading || !loadedImageEl ? (
        <div className="py-20 text-center text-xs text-[var(--sk-muted)]">
          Préparation de la photo en haute définition…
        </div>
      ) : currentSection === 'retouch' ? (
        <RetouchStudioView
          photo={activePhoto}
          imageEl={loadedImageEl}
          onChangePhoto={updateActivePhoto}
          onCopyLook={() => handleCopyLook(activePhoto)}
          onOpenExport={() => setExportOpen(true)}
          onNotify={notify}
        />
      ) : currentSection === 'stylize' ? (
        <StylizeStudioView
          photo={activePhoto}
          imageEl={loadedImageEl}
          onChangePhoto={updateActivePhoto}
          onCopyLook={() => handleCopyLook(activePhoto)}
          onSaveToLibrary={handleSaveMergedToLibrary}
          onOpenExport={() => setExportOpen(true)}
          onNotify={notify}
        />
      ) : currentSection === 'frames' ? (
        <FramesStudioView
          photo={activePhoto}
          imageEl={loadedImageEl}
          onChangePhoto={updateActivePhoto}
          onOpenExport={() => setExportOpen(true)}
        />
      ) : (
        <PanoramicStudioView
          photo={activePhoto}
          imageEl={loadedImageEl}
          onNotify={notify}
        />
      )}

      {/* Controlled Export & Compression Modal */}
      {exportOpen && activePhoto && loadedImageEl && (
        <ExportPhotoModal
          photo={activePhoto}
          imageEl={loadedImageEl}
          onClose={() => setExportOpen(false)}
          onSendToEsquisse={handleSendToEsquisse}
          onNotify={notify}
        />
      )}

      {/* Side-by-Side Photo Comparator Modal */}
      {compareOpen && photos.length >= 2 && (
        <CompareModal
          photos={photos}
          initialLeftId={activePhoto?.id}
          initialRightId={photos.find((p) => p.id !== activePhoto?.id)?.id}
          onClose={() => setCompareOpen(false)}
          onOpenRetouch={(photoId) => openPhotoIn(photoId, 'retouch')}
          onDeletePhoto={handleDeletePhoto}
        />
      )}
    </AppShell>
  );
}
