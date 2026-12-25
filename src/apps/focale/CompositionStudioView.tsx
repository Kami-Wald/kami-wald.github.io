import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  LayoutGrid,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  canvasToBlob,
  loadImageFromBlob,
  renderCompositionToCanvas,
  renderPhotoToCanvas,
} from './photoEngine';
import { formatBytes, loadPhotoOriginalBlob } from './storage';
import {
  COMPOSITION_LAYOUTS,
  type CompositionLayoutDef,
  type CompositionSlotStyleId,
  type ExportFormat,
  type FocalePhoto,
} from './types';

interface CompositionStudioViewProps {
  photos: FocalePhoto[];
  onTriggerImport: () => void;
  onSendToEsquisse: (blob: Blob, filename: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

interface SlotAssignment {
  photoId: string | null;
  offsetX: number; // -1..1
  offsetY: number; // -1..1
}

type OutputFormatId = '1:1' | '4:5' | '3:2' | '16:9' | '9:16';

const OUTPUT_FORMATS: {
  id: OutputFormatId;
  label: string;
  hint: string;
  previewW: number;
  previewH: number;
  exportW: number;
  exportH: number;
  pictoW: number;
  pictoH: number;
}[] = [
  { id: '1:1', label: '1:1', hint: 'Carré', previewW: 900, previewH: 900, exportW: 2048, exportH: 2048, pictoW: 15, pictoH: 15 },
  { id: '4:5', label: '4:5', hint: 'Portrait', previewW: 800, previewH: 1000, exportW: 1600, exportH: 2000, pictoW: 13, pictoH: 16 },
  { id: '3:2', label: '3:2', hint: 'Paysage', previewW: 1020, previewH: 680, exportW: 2100, exportH: 1400, pictoW: 18, pictoH: 12 },
  { id: '16:9', label: '16:9', hint: 'Cinéma', previewW: 1088, previewH: 612, exportW: 2240, exportH: 1260, pictoW: 20, pictoH: 11 },
  { id: '9:16', label: '9:16', hint: 'Story', previewW: 594, previewH: 1056, exportW: 1080, exportH: 1920, pictoW: 10, pictoH: 18 },
];

const SLOT_STYLES: { id: CompositionSlotStyleId; label: string }[] = [
  { id: 'clean', label: 'Net' },
  { id: 'polaroid', label: 'Polaroid' },
  { id: 'stitch', label: 'Pointillés' },
  { id: 'torn', label: 'Déchiré' },
  { id: 'burned', label: 'Brûlé' },
  { id: 'wave', label: 'Vague' },
  { id: 'zigzag', label: 'En pics' },
  { id: 'washi', label: 'Washi' },
];

const BASE_BG_SWATCHES = [
  { hex: '#FFFFFF', label: 'Blanc pur' },
  { hex: '#F6F2E9', label: 'Crème musée' },
  { hex: '#141518', label: 'Noir galerie' },
  { hex: '#2B3242', label: 'Ardoise' },
];

function LayoutMiniPicto({
  layout,
  active,
}: {
  layout: CompositionLayoutDef;
  active: boolean;
}) {
  return (
    <svg
      viewBox="0 0 36 28"
      className="w-9 h-7 shrink-0"
      fill="none"
      aria-hidden="true"
    >
      {layout.slots.map((slot, idx) => {
        const pad = 1.4;
        const x = 1 + slot.x * 34 + (slot.x > 0.001 ? pad / 2 : 0);
        const y = 1 + slot.y * 26 + (slot.y > 0.001 ? pad / 2 : 0);
        const w = Math.max(
          2,
          slot.w * 34 - (slot.x > 0.001 ? pad / 2 : 0) - (slot.x + slot.w < 0.999 ? pad / 2 : 0),
        );
        const h = Math.max(
          2,
          slot.h * 26 - (slot.y > 0.001 ? pad / 2 : 0) - (slot.y + slot.h < 0.999 ? pad / 2 : 0),
        );
        return (
          <rect
            key={idx}
            x={x}
            y={y}
            width={w}
            height={h}
            rx="1.2"
            fill="currentColor"
            fillOpacity={active ? 0.3 : 0.16}
            stroke="currentColor"
            strokeWidth={active ? 1.2 : 0.95}
          />
        );
      })}
    </svg>
  );
}

export function CompositionStudioView({
  photos,
  onTriggerImport,
  onSendToEsquisse,
  onNotify,
}: CompositionStudioViewProps) {
  const [photoCount, setPhotoCount] = useState<2 | 3 | 4 | 5>(() =>
    photos.length >= 3 ? 3 : 2,
  );
  const [layoutId, setLayoutId] = useState<string>(() =>
    photos.length >= 3 ? '3-left-hero' : '2-cols',
  );
  const [slots, setSlots] = useState<SlotAssignment[]>(() =>
    Array.from({ length: 5 }, (_, idx) => ({
      photoId: photos[idx]?.id ?? null,
      offsetX: 0,
      offsetY: 0,
    })),
  );
  const [selectedSlotIdx, setSelectedSlotIdx] = useState<number>(0);

  // Composition style state
  const [outputFormat, setOutputFormat] = useState<OutputFormatId>('4:5');
  const [slotStyle, setSlotStyle] = useState<CompositionSlotStyleId>('clean');
  const [gap, setGap] = useState<number>(14);
  const [outerMargin, setOuterMargin] = useState<number>(28);
  const [radius, setRadius] = useState<number>(8);
  const [bgColor, setBgColor] = useState<string>('#FFFFFF');
  const [caption, setCaption] = useState<string>('');
  const [dateText, setDateText] = useState<string>('');
  const [exportMime, setExportMime] = useState<ExportFormat>('image/jpeg');
  const [working, setWorking] = useState<boolean>(false);

  // Cache decoded HTMLImageElement per photoId to avoid redundant IndexedDB reads
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  // Cache rendered edited canvas per `${photoId}:${updatedAt}` for 60fps preview redraws
  const renderedCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const [cacheVersion, setCacheVersion] = useState(0);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const layoutsForCount = useMemo(
    () => COMPOSITION_LAYOUTS.filter((l) => l.photoCount === photoCount),
    [photoCount],
  );

  const activeLayout = useMemo(
    () => layoutsForCount.find((l) => l.id === layoutId) ?? layoutsForCount[0],
    [layoutsForCount, layoutId],
  );

  const formatDef = useMemo(
    () => OUTPUT_FORMATS.find((f) => f.id === outputFormat) ?? OUTPUT_FORMATS[0],
    [outputFormat],
  );

  // Keep slot assignments valid if photos are added or removed
  useEffect(() => {
    const validIds = new Set(photos.map((p) => p.id));
    setSlots((prev) => {
      let changed = false;
      const next = prev.map((s) => {
        if (s.photoId && !validIds.has(s.photoId)) {
          changed = true;
          return { ...s, photoId: null };
        }
        return s;
      });
      return changed ? next : prev;
    });
  }, [photos]);

  // Decode & pre-render any assigned photo that isn't cached yet
  const activeSlotPhotoIds = useMemo(
    () =>
      slots
        .slice(0, activeLayout.photoCount)
        .map((s) => s.photoId)
        .filter((id): id is string => Boolean(id)),
    [slots, activeLayout.photoCount],
  );

  useEffect(() => {
    let alive = true;
    const uniqueIds = Array.from(new Set(activeSlotPhotoIds));
    const missingPhotos = uniqueIds
      .map((id) => photos.find((p) => p.id === id))
      .filter((p): p is FocalePhoto => Boolean(p))
      .filter((p) => !renderedCacheRef.current.has(`${p.id}:${p.updatedAt}`));

    if (missingPhotos.length === 0) return;

    void (async () => {
      for (const photo of missingPhotos) {
        if (!alive) return;
        let img = imageCacheRef.current.get(photo.id);
        if (!img) {
          const blob = await loadPhotoOriginalBlob(photo.blobId);
          if (!blob || !alive) continue;
          img = await loadImageFromBlob(blob);
          imageCacheRef.current.set(photo.id, img);
        }
        if (!alive) return;
        const rendered = renderPhotoToCanvas({
          img,
          adjustments: { ...photo.adjustments, cropRatio: 'original' },
          masks: photo.masks,
          watermark: { ...photo.watermark, enabled: false },
          stylize: photo.stylize,
          maxSide: 920,
        });
        renderedCacheRef.current.set(`${photo.id}:${photo.updatedAt}`, rendered);
      }
      if (alive) {
        setCacheVersion((v) => v + 1);
      }
    })();

    return () => {
      alive = false;
    };
  }, [activeSlotPhotoIds, photos]);

  // Redraw live composition preview whenever any setting changes
  useEffect(() => {
    const slotInputs = activeLayout.slots.map((_, idx) => {
      const assignment = slots[idx];
      const photo = assignment?.photoId
        ? photos.find((p) => p.id === assignment.photoId)
        : undefined;
      const canvas = photo
        ? (renderedCacheRef.current.get(`${photo.id}:${photo.updatedAt}`) ?? null)
        : null;
      return {
        canvas,
        offsetX: assignment?.offsetX ?? 0,
        offsetY: assignment?.offsetY ?? 0,
      };
    });

    const rendered = renderCompositionToCanvas({
      layout: activeLayout,
      slots: slotInputs,
      width: formatDef.previewW,
      height: formatDef.previewH,
      gap,
      outerMargin,
      radius,
      bgColor,
      slotStyle,
      caption,
      dateText,
    });

    const target = previewCanvasRef.current;
    if (target) {
      target.width = rendered.width;
      target.height = rendered.height;
      target.getContext('2d')?.drawImage(rendered, 0, 0);
    }
  }, [
    activeLayout,
    slots,
    photos,
    formatDef,
    gap,
    outerMargin,
    radius,
    bgColor,
    slotStyle,
    caption,
    dateText,
    cacheVersion,
  ]);

  // Harmonic background suggestions extracted from photos currently placed in the collage
  const harmonicBgSwatches = useMemo(() => {
    const seen = new Set(BASE_BG_SWATCHES.map((b) => b.hex.toUpperCase()));
    const result: string[] = [];
    for (const id of activeSlotPhotoIds) {
      const photo = photos.find((p) => p.id === id);
      if (!photo) continue;
      for (const hex of photo.palette.slice(0, 2)) {
        const up = hex.toUpperCase();
        if (!seen.has(up)) {
          seen.add(up);
          result.push(hex);
        }
        if (result.length >= 4) return result;
      }
    }
    return result;
  }, [activeSlotPhotoIds, photos]);

  const handleChangeCount = (nextCount: 2 | 3 | 4 | 5) => {
    setPhotoCount(nextCount);
    const firstLayout = COMPOSITION_LAYOUTS.find((l) => l.photoCount === nextCount);
    if (firstLayout) setLayoutId(firstLayout.id);
    if (selectedSlotIdx >= nextCount) setSelectedSlotIdx(0);
    // Auto-fill newly exposed empty slots if user has photos in library
    setSlots((prev) =>
      prev.map((slot, idx) => {
        if (idx < nextCount && !slot.photoId && photos.length > 0) {
          return {
            photoId: photos[idx % photos.length].id,
            offsetX: 0,
            offsetY: 0,
          };
        }
        return slot;
      }),
    );
  };

  const assignPhotoToSelectedSlot = (photoId: string) => {
    setSlots((prev) =>
      prev.map((s, idx) =>
        idx === selectedSlotIdx ? { photoId, offsetX: 0, offsetY: 0 } : s,
      ),
    );
    // Advance selection to the next empty slot for super fast multi-photo assembly
    const nextEmpty = slots.findIndex(
      (s, idx) => idx < activeLayout.photoCount && idx !== selectedSlotIdx && !s.photoId,
    );
    if (nextEmpty !== -1) {
      setSelectedSlotIdx(nextEmpty);
    }
  };

  const handleAutoFill = () => {
    if (photos.length === 0) {
      onNotify('Importez d’abord au moins une photo dans Focale.', 'info');
      return;
    }
    setSlots((prev) =>
      prev.map((s, idx) =>
        idx < activeLayout.photoCount
          ? { photoId: photos[idx % photos.length].id, offsetX: 0, offsetY: 0 }
          : s,
      ),
    );
    onNotify(`Cases remplies automatiquement (${activeLayout.photoCount} emplacements).`, 'success');
  };

  const handleSwapWithNext = () => {
    const nextIdx = (selectedSlotIdx + 1) % activeLayout.photoCount;
    setSlots((prev) => {
      const copy = [...prev];
      const tmp = copy[selectedSlotIdx];
      copy[selectedSlotIdx] = copy[nextIdx];
      copy[nextIdx] = tmp;
      return copy;
    });
    setSelectedSlotIdx(nextIdx);
  };

  const handleClearSelectedSlot = () => {
    setSlots((prev) =>
      prev.map((s, idx) =>
        idx === selectedSlotIdx ? { photoId: null, offsetX: 0, offsetY: 0 } : s,
      ),
    );
  };

  const updateSelectedSlotOffset = (axis: 'offsetX' | 'offsetY', value: number) => {
    setSlots((prev) =>
      prev.map((s, idx) => (idx === selectedSlotIdx ? { ...s, [axis]: value } : s)),
    );
  };

  const buildHighResBlob = async (): Promise<Blob> => {
    const scaleFactor = formatDef.exportW / formatDef.previewW;
    const hiResSlots = await Promise.all(
      activeLayout.slots.map(async (_, idx) => {
        const assignment = slots[idx];
        const photo = assignment?.photoId
          ? photos.find((p) => p.id === assignment.photoId)
          : undefined;
        if (!photo) {
          return { canvas: null, offsetX: 0, offsetY: 0 };
        }
        let img = imageCacheRef.current.get(photo.id);
        if (!img) {
          const blob = await loadPhotoOriginalBlob(photo.blobId);
          if (!blob) return { canvas: null, offsetX: 0, offsetY: 0 };
          img = await loadImageFromBlob(blob);
          imageCacheRef.current.set(photo.id, img);
        }
        const rendered = renderPhotoToCanvas({
          img,
          adjustments: { ...photo.adjustments, cropRatio: 'original' },
          masks: photo.masks,
          watermark: { ...photo.watermark, enabled: false },
          stylize: photo.stylize,
          maxSide: 1600,
        });
        return {
          canvas: rendered,
          offsetX: assignment.offsetX,
          offsetY: assignment.offsetY,
        };
      }),
    );

    const outCanvas = renderCompositionToCanvas({
      layout: activeLayout,
      slots: hiResSlots,
      width: formatDef.exportW,
      height: formatDef.exportH,
      gap: Math.round(gap * scaleFactor),
      outerMargin: Math.round(outerMargin * scaleFactor),
      radius: Math.round(radius * scaleFactor),
      bgColor,
      slotStyle,
      caption,
      dateText,
    });
    return canvasToBlob(outCanvas, exportMime, 0.92);
  };

  const ext = exportMime === 'image/png' ? 'png' : exportMime === 'image/webp' ? 'webp' : 'jpg';
  const fileName = `composition-${activeLayout.photoCount}-photos.${ext}`;

  const handleDownload = async () => {
    setWorking(true);
    try {
      const blob = await buildHighResBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify(
        `Composition haute définition exportée (${formatBytes(blob.size)}, sans EXIF/GPS).`,
        'success',
      );
    } catch {
      onNotify('Impossible d’exporter cette composition.', 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleTransferToEsquisse = async () => {
    setWorking(true);
    try {
      const blob = await buildHighResBlob();
      onSendToEsquisse(blob, fileName);
    } catch {
      onNotify('Impossible de préparer la composition pour Esquisse.', 'error');
    } finally {
      setWorking(false);
    }
  };

  const hasFooter = Boolean(caption.trim() || dateText.trim());
  const footerRatio = hasFooter
    ? Math.round(Math.min(formatDef.previewW, formatDef.previewH) * 0.09) /
      (formatDef.previewH + Math.round(Math.min(formatDef.previewW, formatDef.previewH) * 0.09))
    : 0;
  const gridHeightRatio = 1 - footerRatio;
  const marginXRatio = outerMargin / formatDef.previewW;
  const marginYRatio = (outerMargin / formatDef.previewH) * gridHeightRatio;

  const selectedSlot = slots[selectedSlotIdx];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT STAGE + FILMSTRIP */}
      <div className="lg:col-span-8 space-y-4 min-w-0">
        {/* Top bar: photo count & quick slot actions */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[var(--sk-muted)]">Photos :</span>
            <div className="inline-flex p-1 rounded-xl bg-[var(--sk-surface-muted)]">
              {([2, 3, 4, 5] as const).map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => handleChangeCount(count)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    photoCount === count
                      ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                      : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {count}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleAutoFill}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#4F5D95]" />
              <span>Remplir auto</span>
            </button>
            <button
              type="button"
              onClick={handleSwapWithNext}
              title="Échanger la case sélectionnée avec la suivante"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
              <span className="hidden sm:inline">Permuter</span>
            </button>
            {selectedSlot?.photoId && (
              <button
                type="button"
                onClick={handleClearSelectedSlot}
                title="Vider la case sélectionnée"
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:text-red-600 text-xs font-medium text-[var(--sk-muted)] cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Vider</span>
              </button>
            )}
          </div>
        </div>

        {/* Darkroom Canvas Stage with Clickable Slot Overlay */}
        <div className="rounded-2xl border border-[var(--sk-border)] bg-[#141518] p-5 md:p-7 flex flex-col items-center justify-center min-h-[430px] gap-3">
          <div className="relative inline-block max-w-full max-h-[58vh] select-none">
            <canvas
              ref={previewCanvasRef}
              className="block max-w-full max-h-[58vh] w-auto h-auto rounded-xs shadow-2xl"
            />

            {/* Interactive Slot Hit Targets */}
            <div className="absolute inset-0">
              {activeLayout.slots.map((rect, idx) => {
                const isSelected = idx === selectedSlotIdx;
                const innerW = 1 - marginXRatio * 2;
                const innerH = gridHeightRatio - marginYRatio * 2;
                const leftPct = (marginXRatio + rect.x * innerW) * 100;
                const topPct = (marginYRatio + rect.y * innerH) * 100;
                const widthPct = rect.w * innerW * 100;
                const heightPct = rect.h * innerH * 100;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setSelectedSlotIdx(idx)}
                    aria-label={`Sélectionner la case photo ${idx + 1}`}
                    style={{
                      left: `${leftPct}%`,
                      top: `${topPct}%`,
                      width: `${widthPct}%`,
                      height: `${heightPct}%`,
                    }}
                    className={`absolute transition-all cursor-pointer group ${
                      isSelected
                        ? 'ring-2 ring-inset ring-[#7C90E6] bg-[#4F5D95]/10'
                        : 'hover:ring-1 hover:ring-inset hover:ring-white/60'
                    }`}
                  >
                    <span
                      className={`absolute top-1.5 left-1.5 w-5 h-5 rounded-full text-[10px] font-bold flex items-center justify-center shadow ${
                        isSelected
                          ? 'bg-[#4F5D95] text-white'
                          : 'bg-black/60 text-white/85 opacity-75 group-hover:opacity-100'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-[11px] text-white/65">
            Case active : <span className="text-white font-semibold">Photo {selectedSlotIdx + 1}</span> — cliquez sur une photo ci-dessous pour la placer ou la remplacer.
          </p>
        </div>

        {/* Selected Slot Recenter Controls + Library Filmstrip */}
        <div className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-semibold text-[var(--sk-ink)]">
                Choisir la photo de la case {selectedSlotIdx + 1}
              </p>
              <p className="text-[11px] text-[var(--sk-muted)]">
                Vos retouches (lumière, floutage) réalisées dans Focale sont appliquées automatiquement.
              </p>
            </div>
            <button
              type="button"
              onClick={onTriggerImport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#4F5D95]" />
              <span>Ajouter des photos</span>
            </button>
          </div>

          {/* Horizontal Photo Filmstrip */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {photos.map((photo) => {
              const isAssignedHere = selectedSlot?.photoId === photo.id;
              return (
                <button
                  key={photo.id}
                  type="button"
                  onClick={() => assignPhotoToSelectedSlot(photo.id)}
                  title={`Placer « ${photo.name} » dans la case ${selectedSlotIdx + 1}`}
                  className={`relative w-20 h-16 rounded-xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                    isAssignedHere
                      ? 'border-[#4F5D95] ring-2 ring-[#4F5D95]/30 scale-[1.02]'
                      : 'border-transparent hover:border-[var(--sk-border-strong)] opacity-85 hover:opacity-100'
                  }`}
                >
                  <img
                    src={photo.thumbnailDataUrl}
                    alt={photo.name}
                    className="w-full h-full object-cover"
                  />
                </button>
              );
            })}
            {photos.length === 0 && (
              <p className="text-xs text-[var(--sk-muted)] py-3">
                Aucune photo en photothèque — cliquez sur « Ajouter des photos ».
              </p>
            )}
          </div>

          {/* Fine recenter inside selected slot */}
          {selectedSlot?.photoId && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[var(--sk-border)]">
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--sk-muted)]">Recadrage horizontal (case {selectedSlotIdx + 1})</span>
                  <button
                    type="button"
                    onClick={() => updateSelectedSlotOffset('offsetX', 0)}
                    className="font-mono text-[var(--sk-ink)] cursor-pointer"
                  >
                    {Math.round(selectedSlot.offsetX * 100)} %
                  </button>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={Math.round(selectedSlot.offsetX * 100)}
                  onChange={(e) => updateSelectedSlotOffset('offsetX', Number(e.target.value) / 100)}
                  className="w-full accent-[#4F5D95] cursor-pointer"
                />
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-[var(--sk-muted)]">Recadrage vertical (case {selectedSlotIdx + 1})</span>
                  <button
                    type="button"
                    onClick={() => updateSelectedSlotOffset('offsetY', 0)}
                    className="font-mono text-[var(--sk-ink)] cursor-pointer"
                  >
                    {Math.round(selectedSlot.offsetY * 100)} %
                  </button>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={Math.round(selectedSlot.offsetY * 100)}
                  onChange={(e) => updateSelectedSlotOffset('offsetY', Number(e.target.value) / 100)}
                  className="w-full accent-[#4F5D95] cursor-pointer"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* RIGHT INSPECTOR: STRUCTURE, FORMAT, STYLE, EXPORT */}
      <aside className="lg:col-span-4 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-4 h-4 text-[#4F5D95]" />
          <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
            Composition ({photoCount} photos)
          </h2>
        </div>

        {/* Visual Structure Picker */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--sk-muted)]">Structure</p>
          <div className="grid grid-cols-2 gap-1.5">
            {layoutsForCount.map((layout) => {
              const active = layout.id === activeLayout.id;
              return (
                <button
                  key={layout.id}
                  type="button"
                  onClick={() => setLayoutId(layout.id)}
                  className={`flex items-center gap-2 p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#4F5D95] bg-[#4F5D95]/12 text-[#4F5D95] dark:text-[#A4B3F0]'
                      : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                  }`}
                >
                  <LayoutMiniPicto layout={layout} active={active} />
                  <span className="text-[11px] font-medium text-[var(--sk-ink)] leading-tight">
                    {layout.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Output Format with Mini Shape Pictos */}
        <div className="space-y-1.5 pt-3 border-t border-[var(--sk-border)]">
          <p className="text-xs font-medium text-[var(--sk-muted)]">Format de la planche</p>
          <div className="grid grid-cols-3 gap-1.5">
            {OUTPUT_FORMATS.map((f) => {
              const active = outputFormat === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setOutputFormat(f.id)}
                  className={`flex items-center gap-1.5 px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    active
                      ? 'border-[#4F5D95] bg-[#4F5D95]/12 text-[#4F5D95] dark:text-[#A4B3F0]'
                      : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                  }`}
                >
                  <svg width="22" height="20" viewBox="0 0 24 22" fill="none" aria-hidden="true" className="shrink-0">
                    <rect
                      x={(24 - f.pictoW) / 2}
                      y={(22 - f.pictoH) / 2}
                      width={f.pictoW}
                      height={f.pictoH}
                      rx="2"
                      stroke="currentColor"
                      strokeWidth={active ? 1.6 : 1.25}
                      fill={active ? 'currentColor' : 'none'}
                      fillOpacity={active ? 0.16 : 0}
                    />
                  </svg>
                  <div className="min-w-0">
                    <span className="block text-[11px] font-semibold leading-tight text-[var(--sk-ink)]">
                      {f.label}
                    </span>
                    <span className="block text-[9px] text-[var(--sk-muted)] truncate">{f.hint}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Slot Finish Style (8 styles) */}
        <div className="space-y-1.5 pt-3 border-t border-[var(--sk-border)]">
          <p className="text-xs font-medium text-[var(--sk-muted)]">
            Style des cases ({SLOT_STYLES.length})
          </p>
          <div className="grid grid-cols-4 gap-1.5">
            {SLOT_STYLES.map((st) => (
              <button
                key={st.id}
                type="button"
                onClick={() => setSlotStyle(st.id)}
                className={`py-1.5 px-1 rounded-lg border text-[11px] font-medium cursor-pointer truncate ${
                  slotStyle === st.id
                    ? 'border-[#4F5D95] bg-[#4F5D95]/12 text-[#4F5D95] dark:text-[#A4B3F0]'
                    : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>
        </div>

        {/* Spacing / Margin / Radius Sliders */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--sk-border)]">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--sk-muted)]">Espacement</span>
              <span className="font-mono tabular-nums">{gap} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={40}
              value={gap}
              onChange={(e) => setGap(Number(e.target.value))}
              className="w-full accent-[#4F5D95] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--sk-muted)]">Marge extérieure</span>
              <span className="font-mono tabular-nums">{outerMargin} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={64}
              value={outerMargin}
              onChange={(e) => setOuterMargin(Number(e.target.value))}
              className="w-full accent-[#4F5D95] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--sk-muted)]">Arrondi des coins</span>
              <span className="font-mono tabular-nums">{radius} px</span>
            </div>
            <input
              type="range"
              min={0}
              max={32}
              value={radius}
              onChange={(e) => setRadius(Number(e.target.value))}
              className="w-full accent-[#4F5D95] cursor-pointer"
            />
          </div>
        </div>

        {/* Background Swatches */}
        <div className="space-y-1.5 pt-3 border-t border-[var(--sk-border)]">
          <p className="text-xs font-medium text-[var(--sk-muted)]">Couleur du fond</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {BASE_BG_SWATCHES.map((sw) => (
              <button
                key={sw.hex}
                type="button"
                title={sw.label}
                onClick={() => setBgColor(sw.hex)}
                className={`w-7 h-7 rounded-lg border cursor-pointer transition-transform ${
                  bgColor.toUpperCase() === sw.hex.toUpperCase()
                    ? 'ring-2 ring-[#4F5D95] scale-105 border-black/20'
                    : 'border-black/15'
                }`}
                style={{ backgroundColor: sw.hex }}
              />
            ))}
            {harmonicBgSwatches.map((hex) => (
              <button
                key={hex}
                type="button"
                title={`Teinte harmonique ${hex}`}
                onClick={() => setBgColor(hex)}
                className={`w-7 h-7 rounded-lg border cursor-pointer transition-transform ${
                  bgColor.toUpperCase() === hex.toUpperCase()
                    ? 'ring-2 ring-[#4F5D95] scale-105 border-black/20'
                    : 'border-black/15'
                }`}
                style={{ backgroundColor: hex }}
              />
            ))}
          </div>
        </div>

        {/* Footer Caption & Date */}
        <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[var(--sk-border)]">
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--sk-muted)]">Titre / Légende</span>
            <input
              type="text"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Ex : Week-end mer"
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#4F5D95]"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-[var(--sk-muted)]">Date / note</span>
            <input
              type="text"
              value={dateText}
              onChange={(e) => setDateText(e.target.value)}
              placeholder="Août 2026"
              className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#4F5D95]"
            />
          </label>
        </div>

        {/* Export format & actions */}
        <div className="space-y-2 pt-3 border-t border-[var(--sk-border)]">
          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'image/jpeg', label: 'JPG' },
                { id: 'image/png', label: 'PNG' },
                { id: 'image/webp', label: 'WebP' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setExportMime(m.id)}
                className={`py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  exportMime === m.id
                    ? 'border-[#4F5D95] bg-[#4F5D95]/12 text-[#4F5D95] dark:text-[#A4B3F0]'
                    : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={working}
              className="w-full py-2.5 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{working ? 'Création HD…' : `Télécharger (${formatDef.exportW}×${formatDef.exportH})`}</span>
            </button>
            <button
              type="button"
              onClick={() => void handleTransferToEsquisse()}
              disabled={working}
              className="w-full py-2 rounded-xl border border-[var(--sk-border-strong)] hover:bg-[var(--sk-surface-muted)] text-xs font-semibold text-[var(--sk-ink)] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Envoyer dans Esquisse</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>
    </div>
  );
}
