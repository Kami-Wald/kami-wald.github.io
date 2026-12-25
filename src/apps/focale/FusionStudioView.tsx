import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  ArrowLeftRight,
  ArrowUpRight,
  Download,
  Layers,
  Move,
  RotateCcw,
  Save,
  Upload,
} from 'lucide-react';
import {
  canvasToBlob,
  loadImageFromBlob,
  renderDoubleExposureToCanvas,
  renderPhotoToCanvas,
} from './photoEngine';
import { formatBytes, loadPhotoOriginalBlob } from './storage';
import type {
  BlendModeId,
  ExportFormat,
  FadeMaskId,
  FocalePhoto,
} from './types';

interface FusionStudioViewProps {
  photos: FocalePhoto[];
  onTriggerImport: () => void;
  onSaveToLibrary: (blob: Blob, filename: string) => Promise<void>;
  onSendToEsquisse: (blob: Blob, filename: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const BLEND_MODES: { id: BlendModeId; label: string; desc: string }[] = [
  { id: 'screen', label: 'Superposition', desc: 'Effet double exposition lumineux.' },
  { id: 'multiply', label: 'Produit', desc: 'Fusionne les ombres et renforce les noirs.' },
  { id: 'overlay', label: 'Incrustation', desc: 'Mélange contrasté et vibrant.' },
  { id: 'soft-light', label: 'Lumière tamisée', desc: 'Fusion douce et cinématographique.' },
  { id: 'lighten', label: 'Éclaircir', desc: 'Ne garde que les zones les plus claires.' },
  { id: 'darken', label: 'Obscurcir', desc: 'Ne garde que les zones les plus sombres.' },
  { id: 'source-over', label: 'Normal', desc: 'Superposition classique par opacité.' },
  { id: 'difference', label: 'Différence', desc: 'Rendu graphique et inversé créatif.' },
];

const FADE_MASKS: { id: FadeMaskId; label: string }[] = [
  { id: 'none', label: 'Aucun' },
  { id: 'horizontal', label: 'Gauche → Droite' },
  { id: 'vertical', label: 'Haut → Bas' },
  { id: 'radial', label: 'Centre doux' },
  { id: 'radial-inv', label: 'Bords fondus' },
];

export function FusionStudioView({
  photos,
  onTriggerImport,
  onSaveToLibrary,
  onSendToEsquisse,
  onNotify,
}: FusionStudioViewProps) {
  const [basePhotoId, setBasePhotoId] = useState<string>(photos[0]?.id ?? '');
  const [topPhotoId, setTopPhotoId] = useState<string>(photos[1]?.id ?? photos[0]?.id ?? '');
  const [pickingTarget, setPickingTarget] = useState<'base' | 'top'>('top');

  const [blendMode, setBlendMode] = useState<BlendModeId>('screen');
  const [opacity, setOpacity] = useState<number>(72);
  const [fadeMask, setFadeMask] = useState<FadeMaskId>('none');
  const [fadeSoftness, setFadeSoftness] = useState<number>(65);
  const [topZoom, setTopZoom] = useState<number>(1);
  const [topOffsetX, setTopOffsetX] = useState<number>(0);
  const [topOffsetY, setTopOffsetY] = useState<number>(0);
  const [topRotation, setTopRotation] = useState<number>(0);

  const [exportMime, setExportMime] = useState<ExportFormat>('image/jpeg');
  const [working, setWorking] = useState(false);

  // Direct drag-to-move for top layer
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<{
    clientX: number;
    clientY: number;
    ox: number;
    oy: number;
    w: number;
    h: number;
  } | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const renderedCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const [cacheVersion, setCacheVersion] = useState(0);

  const basePhoto = useMemo(
    () => photos.find((p) => p.id === basePhotoId) ?? photos[0] ?? null,
    [photos, basePhotoId],
  );
  const topPhoto = useMemo(
    () => photos.find((p) => p.id === topPhotoId) ?? photos[1] ?? photos[0] ?? null,
    [photos, topPhotoId],
  );

  // Ensure both chosen photos are decoded & pre-rendered with their Focale adjustments
  useEffect(() => {
    let alive = true;
    const needed = [basePhoto, topPhoto].filter((p): p is FocalePhoto => Boolean(p));
    const missing = needed.filter(
      (p) => !renderedCacheRef.current.has(`${p.id}:${p.updatedAt}`),
    );
    if (missing.length === 0) return;

    void (async () => {
      for (const p of missing) {
        if (!alive) return;
        let img = imageCacheRef.current.get(p.id);
        if (!img) {
          const blob = await loadPhotoOriginalBlob(p.blobId);
          if (!blob || !alive) continue;
          img = await loadImageFromBlob(blob);
          imageCacheRef.current.set(p.id, img);
        }
        if (!alive) return;
        const rendered = renderPhotoToCanvas({
          img,
          adjustments: p.adjustments,
          masks: p.masks,
          watermark: { ...p.watermark, enabled: false },
          stylize: p.stylize,
          maxSide: 960,
        });
        renderedCacheRef.current.set(`${p.id}:${p.updatedAt}`, rendered);
      }
      if (alive) setCacheVersion((v) => v + 1);
    })();

    return () => {
      alive = false;
    };
  }, [basePhoto, topPhoto]);

  // Live 60fps double exposure preview render
  useEffect(() => {
    if (!basePhoto) return;
    const baseCanvas = renderedCacheRef.current.get(`${basePhoto.id}:${basePhoto.updatedAt}`);
    if (!baseCanvas) return;
    const topCanvas = topPhoto
      ? (renderedCacheRef.current.get(`${topPhoto.id}:${topPhoto.updatedAt}`) ?? null)
      : null;

    const merged = renderDoubleExposureToCanvas({
      baseCanvas,
      topCanvas,
      blendMode,
      opacity: opacity / 100,
      topZoom,
      topOffsetX,
      topOffsetY,
      topRotation,
      fadeMask,
      fadeSoftness: fadeSoftness / 100,
    });

    const target = previewCanvasRef.current;
    if (target) {
      target.width = merged.width;
      target.height = merged.height;
      target.getContext('2d')?.drawImage(merged, 0, 0);
    }
  }, [
    basePhoto,
    topPhoto,
    blendMode,
    opacity,
    topZoom,
    topOffsetX,
    topOffsetY,
    topRotation,
    fadeMask,
    fadeSoftness,
    cacheVersion,
  ]);

  const handleCanvasMouseDown = (ev: ReactMouseEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !topPhoto) return;
    const rect = canvas.getBoundingClientRect();
    dragRef.current = {
      clientX: ev.clientX,
      clientY: ev.clientY,
      ox: topOffsetX,
      oy: topOffsetY,
      w: Math.max(100, rect.width),
      h: Math.max(100, rect.height),
    };
    setIsDragging(true);
  };

  const handleCanvasMouseMove = (ev: ReactMouseEvent<HTMLCanvasElement>) => {
    if (!isDragging || !dragRef.current) return;
    const d = dragRef.current;
    const dx = (ev.clientX - d.clientX) / (d.w * 0.55);
    const dy = (ev.clientY - d.clientY) / (d.h * 0.55);
    setTopOffsetX(Math.max(-1, Math.min(1, d.ox + dx)));
    setTopOffsetY(Math.max(-1, Math.min(1, d.oy + dy)));
  };

  const handleCanvasMouseUp = () => {
    dragRef.current = null;
    setIsDragging(false);
  };

  const handleSwapPhotos = () => {
    if (!basePhoto || !topPhoto) return;
    setBasePhotoId(topPhoto.id);
    setTopPhotoId(basePhoto.id);
  };

  const handleResetTransform = () => {
    setTopZoom(1);
    setTopOffsetX(0);
    setTopOffsetY(0);
    setTopRotation(0);
  };

  const buildHighResBlob = async (): Promise<Blob> => {
    if (!basePhoto) throw new Error('Aucune photo de base.');
    let baseImg = imageCacheRef.current.get(basePhoto.id);
    if (!baseImg) {
      const b = await loadPhotoOriginalBlob(basePhoto.blobId);
      if (!b) throw new Error('Image de base introuvable.');
      baseImg = await loadImageFromBlob(b);
      imageCacheRef.current.set(basePhoto.id, baseImg);
    }

    let topImg: HTMLImageElement | null = null;
    if (topPhoto) {
      topImg = imageCacheRef.current.get(topPhoto.id) ?? null;
      if (!topImg) {
        const b = await loadPhotoOriginalBlob(topPhoto.blobId);
        if (b) {
          topImg = await loadImageFromBlob(b);
          imageCacheRef.current.set(topPhoto.id, topImg);
        }
      }
    }

    const baseCanvas = renderPhotoToCanvas({
      img: baseImg,
      adjustments: basePhoto.adjustments,
      masks: basePhoto.masks,
      watermark: { ...basePhoto.watermark, enabled: false },
      stylize: basePhoto.stylize,
      maxSide: 2000,
    });
    const topCanvas =
      topImg && topPhoto
        ? renderPhotoToCanvas({
            img: topImg,
            adjustments: topPhoto.adjustments,
            masks: topPhoto.masks,
            watermark: { ...topPhoto.watermark, enabled: false },
            stylize: topPhoto.stylize,
            maxSide: 2000,
          })
        : null;

    const merged = renderDoubleExposureToCanvas({
      baseCanvas,
      topCanvas,
      blendMode,
      opacity: opacity / 100,
      topZoom,
      topOffsetX,
      topOffsetY,
      topRotation,
      fadeMask,
      fadeSoftness: fadeSoftness / 100,
    });

    return canvasToBlob(merged, exportMime, 0.92);
  };

  const ext = exportMime === 'image/png' ? 'png' : exportMime === 'image/webp' ? 'webp' : 'jpg';
  const outFilename = `fusion-double-expo.${ext}`;

  const handleDownload = async () => {
    setWorking(true);
    try {
      const blob = await buildHighResBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outFilename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify(`Fusion exportée en HD (${formatBytes(blob.size)}, sans EXIF).`, 'success');
    } catch {
      onNotify('Impossible d’exporter cette fusion.', 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleSaveCopyToLibrary = async () => {
    setWorking(true);
    try {
      const blob = await buildHighResBlob();
      await onSaveToLibrary(blob, `Fusion · ${basePhoto?.name.replace(/\.[^.]+$/, '') || 'photo'}.${ext}`);
    } catch {
      onNotify('Impossible d’enregistrer la fusion dans votre photothèque.', 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleTransferToEsquisse = async () => {
    setWorking(true);
    try {
      const blob = await buildHighResBlob();
      onSendToEsquisse(blob, outFilename);
    } catch {
      onNotify('Impossible de préparer la fusion pour Esquisse.', 'error');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* LEFT: STAGE + PHOTO A/B SELECTOR FILMSTRIP */}
      <div className="lg:col-span-8 space-y-4 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--sk-surface-muted)]">
            <button
              type="button"
              onClick={() => setPickingTarget('base')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                pickingTarget === 'base'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              1. Photo de fond
            </button>
            <button
              type="button"
              onClick={() => setPickingTarget('top')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                pickingTarget === 'top'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              2. Photo fusionnée
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleSwapPhotos}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#4F5D95]" />
              <span>Inverser 1 ↔ 2</span>
            </button>
            <button
              type="button"
              onClick={handleResetTransform}
              title="Recentrer la photo fusionnée"
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Recentrer</span>
            </button>
          </div>
        </div>

        {/* Interactive Darkroom Fusion Stage */}
        <div className="rounded-2xl border border-[var(--sk-border)] bg-[#141518] p-5 md:p-7 flex flex-col items-center justify-center min-h-[430px] gap-3">
          {basePhoto ? (
            <canvas
              ref={previewCanvasRef}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseUp}
              className={`block max-w-full max-h-[58vh] w-auto h-auto rounded-md shadow-2xl select-none ${
                isDragging ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            />
          ) : (
            <p className="text-xs text-white/60">
              Importez au moins deux photos pour créer une fusion.
            </p>
          )}
          <p className="text-[11px] text-white/65 inline-flex items-center gap-1.5">
            <Move className="w-3.5 h-3.5" />
            <span>Glissez directement sur l’image pour déplacer la 2e photo fusionnée.</span>
          </p>
        </div>

        {/* Filmstrip Picker */}
        <div className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-[var(--sk-ink)]">
              {pickingTarget === 'base'
                ? 'Choisir la photo de fond (1)'
                : 'Choisir la photo à fusionner par-dessus (2)'}
            </p>
            <button
              type="button"
              onClick={onTriggerImport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5 text-[#4F5D95]" />
              <span>Ajouter des photos</span>
            </button>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {photos.map((p) => {
              const isBase = basePhoto?.id === p.id;
              const isTop = topPhoto?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    if (pickingTarget === 'base') setBasePhotoId(p.id);
                    else setTopPhotoId(p.id);
                  }}
                  className={`relative w-20 h-16 rounded-xl overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${
                    (pickingTarget === 'base' && isBase) || (pickingTarget === 'top' && isTop)
                      ? 'border-[#4F5D95] ring-2 ring-[#4F5D95]/30 scale-[1.02]'
                      : 'border-transparent opacity-85 hover:opacity-100'
                  }`}
                >
                  <img
                    src={p.thumbnailDataUrl}
                    alt={p.name}
                    className="w-full h-full object-cover"
                  />
                  {(isBase || isTop) && (
                    <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-white text-[9px] font-bold">
                      {isBase && isTop ? '1 & 2' : isBase ? 'Fond' : 'Fusion'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT: BLEND MODE, OPACITY, FADE MASK, TRANSFORM & EXPORT */}
      <aside className="lg:col-span-4 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-[#4F5D95]" />
          <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
            Fusion & Double exposition
          </h2>
        </div>

        {/* 8 Blend Modes */}
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[var(--sk-muted)]">Mode de fusion (8)</p>
          <div className="grid grid-cols-2 gap-1.5">
            {BLEND_MODES.map((m) => {
              const active = blendMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  title={m.desc}
                  onClick={() => setBlendMode(m.id)}
                  className={`text-left px-2.5 py-2 rounded-xl border transition-colors cursor-pointer ${
                    active
                      ? 'border-[#4F5D95] bg-[#4F5D95]/12 text-[#4F5D95] dark:text-[#A4B3F0]'
                      : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                  }`}
                >
                  <span className="block text-[11px] font-semibold text-[var(--sk-ink)] truncate">
                    {m.label}
                  </span>
                  <span className="block text-[10px] text-[var(--sk-muted)] truncate">
                    {m.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Opacity */}
        <div className="space-y-1 pt-3 border-t border-[var(--sk-border)]">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[var(--sk-muted)] font-medium">Opacité de la fusion</span>
            <span className="font-mono text-[11px] tabular-nums">{opacity} %</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
            className="w-full accent-[#4F5D95] cursor-pointer"
          />
        </div>

        {/* Fade Mask */}
        <div className="space-y-2 pt-3 border-t border-[var(--sk-border)]">
          <p className="text-xs font-medium text-[var(--sk-muted)]">Fondu progressif</p>
          <div className="flex flex-wrap gap-1.5">
            {FADE_MASKS.map((fm) => (
              <button
                key={fm.id}
                type="button"
                onClick={() => setFadeMask(fm.id)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium cursor-pointer ${
                  fadeMask === fm.id
                    ? 'border-[#4F5D95] bg-[#4F5D95]/12 text-[#4F5D95] dark:text-[#A4B3F0]'
                    : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                }`}
              >
                {fm.label}
              </button>
            ))}
          </div>

          {fadeMask !== 'none' && (
            <div className="space-y-1 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--sk-muted)]">Douceur de la transition</span>
                <span className="font-mono tabular-nums">{fadeSoftness} %</span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                value={fadeSoftness}
                onChange={(e) => setFadeSoftness(Number(e.target.value))}
                className="w-full accent-[#4F5D95] cursor-pointer"
              />
            </div>
          )}
        </div>

        {/* Top Photo Transform */}
        <div className="space-y-2.5 pt-3 border-t border-[var(--sk-border)]">
          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--sk-muted)]">Zoom de la 2e photo</span>
              <button
                type="button"
                onClick={() => setTopZoom(1)}
                className="font-mono tabular-nums cursor-pointer"
              >
                {Math.round(topZoom * 100)} %
              </button>
            </div>
            <input
              type="range"
              min={50}
              max={250}
              step={5}
              value={Math.round(topZoom * 100)}
              onChange={(e) => setTopZoom(Number(e.target.value) / 100)}
              className="w-full accent-[#4F5D95] cursor-pointer"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--sk-muted)]">Rotation de la 2e photo</span>
              <button
                type="button"
                onClick={() => setTopRotation(0)}
                className="font-mono tabular-nums cursor-pointer"
              >
                {topRotation}°
              </button>
            </div>
            <input
              type="range"
              min={-180}
              max={180}
              value={topRotation}
              onChange={(e) => setTopRotation(Number(e.target.value))}
              className="w-full accent-[#4F5D95] cursor-pointer"
            />
          </div>
        </div>

        {/* Save / Export Actions */}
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

          <button
            type="button"
            onClick={() => void handleSaveCopyToLibrary()}
            disabled={working || !basePhoto}
            className="w-full py-2 rounded-xl bg-[#4F5D95]/14 hover:bg-[#4F5D95]/22 text-[#4F5D95] dark:text-[#A4B3F0] text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Enregistrer dans ma photothèque</span>
          </button>

          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={working || !basePhoto}
            className="w-full py-2.5 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{working ? 'Fusion HD…' : 'Télécharger la fusion'}</span>
          </button>

          <button
            type="button"
            onClick={() => void handleTransferToEsquisse()}
            disabled={working || !basePhoto}
            className="w-full py-2 rounded-xl border border-[var(--sk-border-strong)] hover:bg-[var(--sk-surface-muted)] text-xs font-semibold text-[var(--sk-ink)] disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <span>Envoyer dans Esquisse</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </aside>
    </div>
  );
}
