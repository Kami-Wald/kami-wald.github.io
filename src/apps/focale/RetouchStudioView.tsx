import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  ArrowLeftRight,
  Check,
  Columns2,
  Copy,
  Crop,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Move,
  Pipette,
  RotateCcw,
  RotateCw,
  Shield,
  SlidersHorizontal,
  Trash2,
  Type,
  Undo2,
  Wand2,
} from 'lucide-react';
import { computeAutoAdjustments, renderPhotoToCanvas } from './photoEngine';
import { makeFocaleId } from './storage';
import {
  DEFAULT_ADJUSTMENTS,
  PHOTO_PRESETS,
  type CropRatioId,
  type FocalePhoto,
  type PhotoAdjustments,
  type PresetCategory,
  type PrivacyMode,
} from './types';

interface RetouchStudioViewProps {
  photo: FocalePhoto;
  imageEl: HTMLImageElement;
  onChangePhoto: (updater: (prev: FocalePhoto) => FocalePhoto) => void;
  onCopyLook: () => void;
  onOpenExport: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

type CanvasTool = 'preview' | 'compare' | 'eyedropper' | 'privacy';
type InspectorTab = 'light' | 'crop' | 'privacy' | 'color';

const CROP_RATIO_ITEMS: {
  id: CropRatioId;
  label: string;
  hint: string;
  w: number;
  h: number;
}[] = [
  { id: 'original', label: 'Origine', hint: 'Ratio natif', w: 18, h: 14 },
  { id: 'custom', label: 'Libre (px)', hint: 'Sur mesure', w: 18, h: 14 },
  { id: '1:1', label: '1:1', hint: 'Carré', w: 15, h: 15 },
  { id: '4:5', label: '4:5', hint: 'Portrait', w: 13, h: 16 },
  { id: '4:3', label: '4:3', hint: 'Classique', w: 17, h: 13 },
  { id: '3:2', label: '3:2', hint: 'Photo', w: 18, h: 12 },
  { id: '2:3', label: '2:3', hint: 'Vertical', w: 11, h: 17 },
  { id: '16:9', label: '16:9', hint: 'Cinéma', w: 20, h: 11 },
  { id: '9:16', label: '9:16', hint: 'Story', w: 10, h: 18 },
];

function CropRatioPicto({
  ratio,
  w,
  h,
  active,
}: {
  ratio: CropRatioId;
  w: number;
  h: number;
  active: boolean;
}) {
  const x = (24 - w) / 2;
  const y = (22 - h) / 2;
  return (
    <svg
      width="24"
      height="22"
      viewBox="0 0 24 22"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={ratio === 'original' || ratio === 'custom' ? 1.5 : 2}
        stroke="currentColor"
        strokeWidth={active ? 1.7 : 1.35}
        strokeDasharray={ratio === 'custom' ? '3 2' : undefined}
        fill={active ? 'currentColor' : 'none'}
        fillOpacity={active ? 0.14 : 0}
      />
      {ratio === 'custom' && (
        <>
          <circle cx={x} cy={y} r="1.4" fill="currentColor" />
          <circle cx={x + w} cy={y + h} r="1.4" fill="currentColor" />
        </>
      )}
    </svg>
  );
}

interface PickedColor {
  hex: string;
  rgb: string;
}

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
  onReset,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (val: number) => void;
  onReset: () => void;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[var(--sk-ink)] font-medium">{label}</span>
        <button
          type="button"
          onClick={onReset}
          title="Réinitialiser ce curseur"
          className="font-mono text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] tabular-nums cursor-pointer"
        >
          {value > 0 && min < 0 ? `+${value}` : value}
          {unit}
        </button>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#4F5D95] cursor-pointer"
      />
    </div>
  );
}

export function RetouchStudioView({
  photo,
  imageEl,
  onChangePhoto,
  onCopyLook,
  onOpenExport,
  onNotify,
}: RetouchStudioViewProps) {
  const [tool, setTool] = useState<CanvasTool>('preview');
  const [tab, setTab] = useState<InspectorTab>('light');
  const [compareSplit, setCompareSplit] = useState(50);
  const [presetCategory, setPresetCategory] = useState<'Tout' | PresetCategory>('Tout');

  // Privacy drawing state
  const [privacyMode, setPrivacyMode] = useState<PrivacyMode>('blur');
  const [privacyStrength, setPrivacyStrength] = useState(6);
  const [dragBox, setDragBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);

  // Direct canvas pan-dragging state (inside Cadrage tab)
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{
    clientX: number;
    clientY: number;
    startOffsetX: number;
    startOffsetY: number;
    rectW: number;
    rectH: number;
  } | null>(null);

  // Eyedropper picked color
  const [pickedColor, setPickedColor] = useState<PickedColor | null>(null);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const editedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Render live edited preview canvas (and original canvas when comparing)
  useEffect(() => {
    const rendered = renderPhotoToCanvas({
      img: imageEl,
      adjustments: photo.adjustments,
      masks: photo.masks,
      watermark: photo.watermark,
      stylize: photo.stylize,
      maxSide: photo.stylize && photo.stylize.effect !== 'none' ? 920 : 1200,
    });
    const target = editedCanvasRef.current;
    if (target) {
      target.width = rendered.width;
      target.height = rendered.height;
      const ctx = target.getContext('2d');
      ctx?.drawImage(rendered, 0, 0);
    }

    if (tool === 'compare') {
      const orig = renderPhotoToCanvas({
        img: imageEl,
        adjustments: photo.adjustments,
        masks: [],
        watermark: { ...photo.watermark, enabled: false },
        maxSide: photo.stylize && photo.stylize.effect !== 'none' ? 920 : 1200,
        bypassEdits: true,
      });
      const origTarget = originalCanvasRef.current;
      if (origTarget) {
        origTarget.width = orig.width;
        origTarget.height = orig.height;
        const oCtx = origTarget.getContext('2d');
        oCtx?.drawImage(orig, 0, 0);
      }
    }
  }, [imageEl, photo.adjustments, photo.masks, photo.watermark, photo.stylize, tool]);

  const updateAdj = useCallback(
    (patch: Partial<PhotoAdjustments>) => {
      onChangePhoto((prev) => ({
        ...prev,
        adjustments: { ...prev.adjustments, ...patch },
      }));
    },
    [onChangePhoto],
  );

  const getNormalizedCoords = (ev: ReactMouseEvent<HTMLCanvasElement>) => {
    const canvas = editedCanvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (ev.clientY - rect.top) / rect.height));
    return { x, y, canvas };
  };

  const canPanInCanvas =
    tab === 'crop' &&
    tool === 'preview' &&
    (photo.adjustments.cropRatio !== 'original' || (photo.adjustments.cropZoom ?? 1) > 1);

  const handleCanvasMouseDown = (ev: ReactMouseEvent<HTMLCanvasElement>) => {
    const pos = getNormalizedCoords(ev);
    if (!pos) return;

    if (tool === 'eyedropper') {
      const px = Math.min(pos.canvas.width - 1, Math.floor(pos.x * pos.canvas.width));
      const py = Math.min(pos.canvas.height - 1, Math.floor(pos.y * pos.canvas.height));
      const ctx = pos.canvas.getContext('2d');
      if (!ctx) return;
      const data = ctx.getImageData(px, py, 1, 1).data;
      const hex =
        '#' +
        [data[0], data[1], data[2]]
          .map((v) => v.toString(16).padStart(2, '0'))
          .join('')
          .toUpperCase();
      setPickedColor({ hex, rgb: `rgb(${data[0]}, ${data[1]}, ${data[2]})` });
      setTab('color');
      void navigator.clipboard?.writeText(hex).catch(() => {});
      setCopiedHex(hex);
      window.setTimeout(() => setCopiedHex(null), 1600);
      onNotify(`Couleur ${hex} copiée dans le presse-papiers.`, 'success');
      return;
    }

    if (tool === 'privacy') {
      dragStartRef.current = { x: pos.x, y: pos.y };
      setDragBox({ x: pos.x, y: pos.y, w: 0, h: 0 });
      return;
    }

    if (canPanInCanvas) {
      const rect = pos.canvas.getBoundingClientRect();
      panStartRef.current = {
        clientX: ev.clientX,
        clientY: ev.clientY,
        startOffsetX: photo.adjustments.cropOffsetX,
        startOffsetY: photo.adjustments.cropOffsetY,
        rectW: Math.max(80, rect.width),
        rectH: Math.max(80, rect.height),
      };
      setIsPanning(true);
    }
  };

  const handleCanvasMouseMove = (ev: ReactMouseEvent<HTMLCanvasElement>) => {
    if (isPanning && panStartRef.current) {
      const p = panStartRef.current;
      const dx = (ev.clientX - p.clientX) / (p.rectW * 0.45);
      const dy = (ev.clientY - p.clientY) / (p.rectH * 0.45);
      // Dragging photo right reveals left side of image => subtract dx
      const nextX = Math.max(-1, Math.min(1, p.startOffsetX - dx));
      const nextY = Math.max(-1, Math.min(1, p.startOffsetY - dy));
      updateAdj({ cropOffsetX: nextX, cropOffsetY: nextY });
      return;
    }

    if (tool !== 'privacy' || !dragStartRef.current) return;
    const pos = getNormalizedCoords(ev);
    if (!pos) return;
    const sx = dragStartRef.current.x;
    const sy = dragStartRef.current.y;
    setDragBox({
      x: Math.min(sx, pos.x),
      y: Math.min(sy, pos.y),
      w: Math.abs(pos.x - sx),
      h: Math.abs(pos.y - sy),
    });
  };

  const handleCanvasMouseUp = () => {
    if (isPanning) {
      panStartRef.current = null;
      setIsPanning(false);
      return;
    }

    if (tool !== 'privacy' || !dragStartRef.current) return;
    dragStartRef.current = null;
    if (dragBox && dragBox.w > 0.015 && dragBox.h > 0.015) {
      const created = {
        id: makeFocaleId('mask'),
        x: dragBox.x,
        y: dragBox.y,
        w: dragBox.w,
        h: dragBox.h,
        mode: privacyMode,
        strength: privacyStrength,
      };
      onChangePhoto((prev) => ({ ...prev, masks: [...prev.masks, created] }));
      onNotify(
        privacyMode === 'blur' ? 'Zone floutée ajoutée.' : 'Zone pixellisée ajoutée.',
        'success',
      );
    }
    setDragBox(null);
  };

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      onNotify(`Code ${hex} copié.`, 'success');
      window.setTimeout(() => setCopiedHex(null), 1500);
    } catch {
      onNotify('Copie impossible depuis ce navigateur.', 'error');
    }
  };

  const adj = photo.adjustments;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Darkroom Stage */}
      <div className="lg:col-span-8 space-y-3 min-w-0">
        {/* Stage Tool Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--sk-surface-muted)]">
            {(
              [
                { id: 'preview', label: 'Aperçu', icon: Eye },
                { id: 'compare', label: 'Avant / Après', icon: Columns2 },
                { id: 'eyedropper', label: 'Pipette', icon: Pipette },
                { id: 'privacy', label: 'Flouter', icon: Shield },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setTool(id);
                  if (id === 'privacy') setTab('privacy');
                  if (id === 'eyedropper') setTab('color');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tool === id
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                updateAdj({ rotation: (((adj.rotation + 90) % 360) as 0 | 90 | 180 | 270) })
              }
              title="Pivoter à droite (90°)"
              aria-label="Pivoter à droite"
              className="w-8 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => updateAdj({ flipH: !adj.flipH })}
              title="Miroir horizontal"
              aria-label="Miroir horizontal"
              className="w-8 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <FlipHorizontal2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onCopyLook}
              title="Copier ces réglages et ce cadre pour les appliquer à d’autres photos"
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#4F5D95]" />
              <span className="hidden sm:inline">Copier le style</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onChangePhoto((prev) => ({
                  ...prev,
                  adjustments: { ...DEFAULT_ADJUSTMENTS },
                }));
                onNotify('Réglages photo réinitialisés.', 'info');
              }}
              title="Réinitialiser les retouches"
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Réinitialiser</span>
            </button>
          </div>
        </div>

        {/* Neutral Photo Canvas Viewport */}
        <div className="rounded-2xl border border-[var(--sk-border)] bg-[#141518] p-4 md:p-6 flex flex-col items-center justify-center min-h-[420px] max-h-[68vh] relative overflow-hidden">
          <div className="relative inline-block max-w-full max-h-[58vh] select-none">
            <canvas
              ref={editedCanvasRef}
              onMouseDown={handleCanvasMouseDown}
              onMouseMove={handleCanvasMouseMove}
              onMouseUp={handleCanvasMouseUp}
              onMouseLeave={handleCanvasMouseUp}
              className={`block max-w-full max-h-[58vh] w-auto h-auto rounded-md shadow-2xl ${
                tool === 'eyedropper' || tool === 'privacy'
                  ? 'cursor-crosshair'
                  : canPanInCanvas
                    ? isPanning
                      ? 'cursor-grabbing'
                      : 'cursor-grab'
                    : 'cursor-default'
              }`}
            />

            {/* Rule-of-thirds overlay while panning/reframing */}
            {isPanning && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-md overflow-hidden border border-white/60"
              >
                <div className="absolute inset-y-0 left-1/3 w-px bg-white/45" />
                <div className="absolute inset-y-0 left-2/3 w-px bg-white/45" />
                <div className="absolute inset-x-0 top-1/3 h-px bg-white/45" />
                <div className="absolute inset-x-0 top-2/3 h-px bg-white/45" />
              </div>
            )}

            {/* Before/After Original Overlay */}
            {tool === 'compare' && (
              <>
                <div
                  className="absolute inset-0 overflow-hidden pointer-events-none rounded-md"
                  style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                >
                  <canvas
                    ref={originalCanvasRef}
                    className="block w-full h-full object-contain"
                  />
                </div>
                <div
                  aria-hidden="true"
                  style={{ left: `${compareSplit}%` }}
                  className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-white shadow-[0_0_8px_rgba(0,0,0,0.8)]"
                />
                <span className="pointer-events-none absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-medium">
                  Original
                </span>
                <span className="pointer-events-none absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-black/65 text-white text-[11px] font-medium">
                  Retouchée
                </span>
              </>
            )}

            {/* Live Privacy Drag Rectangle */}
            {dragBox && (
              <div
                style={{
                  left: `${dragBox.x * 100}%`,
                  top: `${dragBox.y * 100}%`,
                  width: `${dragBox.w * 100}%`,
                  height: `${dragBox.h * 100}%`,
                }}
                className="pointer-events-none absolute border-2 border-dashed border-white bg-white/15 rounded-xs"
              />
            )}
          </div>

          {tool === 'compare' && (
            <div className="w-full max-w-md mt-4 flex items-center gap-3 text-xs text-white/80">
              <span>Original</span>
              <input
                type="range"
                min={0}
                max={100}
                value={compareSplit}
                onChange={(e) => setCompareSplit(Number(e.target.value))}
                aria-label="Curseur Avant / Après"
                className="flex-1 accent-white cursor-pointer"
              />
              <span>Retouchée</span>
            </div>
          )}
        </div>

        {/* Clean Unboxed Metadata Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--sk-muted)] px-1">
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="font-medium text-[var(--sk-ink)]">{photo.name}</span>
            <span aria-hidden="true">·</span>
            <span>
              {photo.width} × {photo.height} px
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {photo.masks.length} zone{photo.masks.length > 1 ? 's' : ''} masquée
              {photo.masks.length > 1 ? 's' : ''}
            </span>
          </div>

          <span>
            {tool === 'eyedropper'
              ? 'Cliquez sur n’importe quel pixel pour copier son code couleur.'
              : tool === 'privacy'
                ? 'Cliquez-glissez sur un visage ou une plaque pour le masquer.'
                : canPanInCanvas
                  ? 'Cliquez-glissez directement la photo dans le cadre pour la recadrer.'
                  : 'Retouche 100 % non destructive et locale.'}
          </span>
        </div>
      </div>

      {/* Right: Inspector Panel */}
      <aside className="lg:col-span-4 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
        {/* Inspector Tabs */}
        <div className="grid grid-cols-4 border-b border-[var(--sk-border)] bg-[var(--sk-surface-muted)]/50">
          {(
            [
              { id: 'light', label: 'Lumière', icon: SlidersHorizontal },
              { id: 'crop', label: 'Cadrage', icon: Crop },
              { id: 'privacy', label: 'Vie privée', icon: Shield },
              { id: 'color', label: 'Couleurs', icon: Pipette },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors cursor-pointer ${
                tab === id
                  ? 'bg-[var(--sk-surface)] text-[#4F5D95] dark:text-[#A4B3F0] font-semibold border-b-2 border-[#4F5D95]'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="p-4 space-y-5 max-h-[65vh] overflow-y-auto">
          {tab === 'light' && (
            <>
              {/* 1-Click Auto Enhance */}
              <button
                type="button"
                onClick={() => {
                  const autoPatch = computeAutoAdjustments(imageEl);
                  updateAdj(autoPatch);
                  onNotify('Retouche Auto appliquée selon la lumière de la photo.', 'success');
                }}
                className="w-full py-2 px-3 rounded-xl bg-[#4F5D95]/12 hover:bg-[#4F5D95]/20 border border-[#4F5D95]/30 text-[#4F5D95] dark:text-[#A4B3F0] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Retouche Auto (équilibre 1 clic)</span>
              </button>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-[var(--sk-muted)]">
                    Ambiances ({PHOTO_PRESETS.length})
                  </p>
                </div>

                {/* Preset category filter */}
                <div className="flex flex-wrap gap-1">
                  {(
                    ['Tout', 'Couleur', 'Vintage', 'Argentique', 'Noir & Blanc', 'Créatif'] as const
                  ).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setPresetCategory(cat)}
                      className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        presetCategory === cat
                          ? 'bg-[#4F5D95] text-white'
                          : 'bg-[var(--sk-surface-muted)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5 max-h-[200px] overflow-y-auto pr-0.5">
                  {PHOTO_PRESETS.filter(
                    (p) => presetCategory === 'Tout' || p.category === presetCategory,
                  ).map((preset) => {
                    const isMatched =
                      adj.exposure === preset.patch.exposure &&
                      adj.contrast === preset.patch.contrast &&
                      adj.saturation === preset.patch.saturation &&
                      adj.warmth === preset.patch.warmth;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateAdj(preset.patch)}
                        className={`flex items-center gap-2 px-2 py-1.5 rounded-lg border text-left transition-colors cursor-pointer ${
                          isMatched
                            ? 'border-[#4F5D95] bg-[#4F5D95]/12 text-[var(--sk-ink)]'
                            : 'border-[var(--sk-border)] hover:border-[#4F5D95]/60 bg-[var(--sk-bg)]/60 text-[var(--sk-ink)]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className="w-5 h-5 rounded-md border border-black/15 shrink-0"
                          style={{
                            background: `linear-gradient(135deg, ${preset.swatch[0]} 50%, ${preset.swatch[1]} 50%)`,
                          }}
                        />
                        <span className="text-[11px] font-medium truncate">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-3.5 pt-2 border-t border-[var(--sk-border)]">
                <SliderRow
                  label="Exposition"
                  value={adj.exposure}
                  min={-50}
                  max={50}
                  onChange={(exposure) => updateAdj({ exposure })}
                  onReset={() => updateAdj({ exposure: 0 })}
                />
                <SliderRow
                  label="Contraste"
                  value={adj.contrast}
                  min={-50}
                  max={50}
                  onChange={(contrast) => updateAdj({ contrast })}
                  onReset={() => updateAdj({ contrast: 0 })}
                />
                <SliderRow
                  label="Ombres"
                  value={adj.shadows ?? 0}
                  min={-50}
                  max={50}
                  onChange={(shadows) => updateAdj({ shadows })}
                  onReset={() => updateAdj({ shadows: 0 })}
                />
                <SliderRow
                  label="Hautes lumières"
                  value={adj.highlights ?? 0}
                  min={-50}
                  max={50}
                  onChange={(highlights) => updateAdj({ highlights })}
                  onReset={() => updateAdj({ highlights: 0 })}
                />
                <SliderRow
                  label="Saturation"
                  value={adj.saturation}
                  min={-100}
                  max={100}
                  onChange={(saturation) =>
                    updateAdj({ saturation, grayscale: saturation <= -100 })
                  }
                  onReset={() => updateAdj({ saturation: 0, grayscale: false })}
                />
                <SliderRow
                  label="Chaleur"
                  value={adj.warmth}
                  min={-50}
                  max={50}
                  onChange={(warmth) => updateAdj({ warmth })}
                  onReset={() => updateAdj({ warmth: 0 })}
                />
                <SliderRow
                  label="Clarté"
                  value={adj.clarity}
                  min={0}
                  max={50}
                  onChange={(clarity) => updateAdj({ clarity })}
                  onReset={() => updateAdj({ clarity: 0 })}
                />
                <SliderRow
                  label="Vignettage"
                  value={adj.vignette}
                  min={0}
                  max={80}
                  onChange={(vignette) => updateAdj({ vignette })}
                  onReset={() => updateAdj({ vignette: 0 })}
                />
                <SliderRow
                  label="Grain argentique"
                  value={adj.grain}
                  min={0}
                  max={50}
                  onChange={(grain) => updateAdj({ grain })}
                  onReset={() => updateAdj({ grain: 0 })}
                />
              </div>
            </>
          )}

          {tab === 'crop' && (
            <div className="space-y-4">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--sk-muted)]">Format & proportions</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {CROP_RATIO_ITEMS.map((item) => {
                    const active = adj.cropRatio === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() =>
                          updateAdj({
                            cropRatio: item.id,
                            cropOffsetX: 0,
                            cropOffsetY: 0,
                            ...(item.id === 'custom'
                              ? {
                                  cropCustomW: adj.cropCustomW || photo.width || 1200,
                                  cropCustomH: adj.cropCustomH || photo.height || 900,
                                }
                              : {}),
                          })
                        }
                        className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#4F5D95] bg-[#4F5D95]/15 text-[#4F5D95] dark:text-[#A4B3F0]'
                            : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                        }`}
                      >
                        <CropRatioPicto ratio={item.id} w={item.w} h={item.h} active={active} />
                        <div className="min-w-0">
                          <span className="block text-xs font-semibold leading-tight text-[var(--sk-ink)]">
                            {item.label}
                          </span>
                          <span className="block text-[10px] text-[var(--sk-muted)] truncate">
                            {item.hint}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Free custom canvas dimensions (px) */}
              {adj.cropRatio === 'custom' && (
                <div className="p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[var(--sk-ink)]">
                      Taille libre du canevas (px)
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateAdj({
                          cropCustomW: adj.cropCustomH || 900,
                          cropCustomH: adj.cropCustomW || 1200,
                        })
                      }
                      title="Inverser largeur et hauteur"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--sk-border)] text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>Inverser</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[var(--sk-muted)]">Largeur</span>
                      <input
                        type="number"
                        min={100}
                        max={6000}
                        step={10}
                        value={adj.cropCustomW ?? 1200}
                        onChange={(e) => {
                          const v = Math.max(100, Math.min(6000, Number(e.target.value) || 100));
                          updateAdj({ cropCustomW: v });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] font-mono text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#4F5D95]"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] text-[var(--sk-muted)]">Hauteur</span>
                      <input
                        type="number"
                        min={100}
                        max={6000}
                        step={10}
                        value={adj.cropCustomH ?? 900}
                        onChange={(e) => {
                          const v = Math.max(100, Math.min(6000, Number(e.target.value) || 100));
                          updateAdj({ cropCustomH: v });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] font-mono text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#4F5D95]"
                      />
                    </label>
                  </div>
                </div>
              )}

              {/* Inner zoom & free drag-to-reframe */}
              <div className="space-y-3 pt-2 border-t border-[var(--sk-border)]">
                <SliderRow
                  label="Zoom dans le cadre"
                  value={Math.round((adj.cropZoom ?? 1) * 100)}
                  min={100}
                  max={300}
                  step={5}
                  unit="%"
                  onChange={(v) =>
                    updateAdj({
                      cropZoom: v / 100,
                      ...(v <= 100 && adj.cropRatio === 'original'
                        ? { cropOffsetX: 0, cropOffsetY: 0 }
                        : {}),
                    })
                  }
                  onReset={() => updateAdj({ cropZoom: 1, cropOffsetX: 0, cropOffsetY: 0 })}
                />

                {(adj.cropRatio !== 'original' || (adj.cropZoom ?? 1) > 1) ? (
                  <>
                    <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#4F5D95]/10 text-[#4F5D95] dark:text-[#A4B3F0] text-[11px] font-medium">
                      <Move className="w-3.5 h-3.5 shrink-0" />
                      <span>Glissez la photo directement sur l’aperçu pour recadrer</span>
                    </div>
                    <SliderRow
                      label="Décalage horizontal"
                      value={Math.round(adj.cropOffsetX * 100)}
                      min={-100}
                      max={100}
                      unit="%"
                      onChange={(v) => updateAdj({ cropOffsetX: v / 100 })}
                      onReset={() => updateAdj({ cropOffsetX: 0 })}
                    />
                    <SliderRow
                      label="Décalage vertical"
                      value={Math.round(adj.cropOffsetY * 100)}
                      min={-100}
                      max={100}
                      unit="%"
                      onChange={(v) => updateAdj({ cropOffsetY: v / 100 })}
                      onReset={() => updateAdj({ cropOffsetY: 0 })}
                    />
                  </>
                ) : (
                  <p className="text-[11px] text-[var(--sk-muted)]">
                    Choisissez un format, « Libre (px) » ou augmentez le zoom pour déplacer la photo dans le cadre.
                  </p>
                )}
              </div>

              <div className="space-y-2 pt-2 border-t border-[var(--sk-border)]">
                <p className="text-xs font-semibold text-[var(--sk-muted)]">Orientation</p>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      updateAdj({
                        rotation: (((adj.rotation + 90) % 360) as 0 | 90 | 180 | 270),
                      })
                    }
                    className="inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>+90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAdj({ flipH: !adj.flipH })}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      adj.flipH
                        ? 'border-[#4F5D95] bg-[#4F5D95]/15 text-[#4F5D95]'
                        : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    <span>Miroir H</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => updateAdj({ flipV: !adj.flipV })}
                    className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      adj.flipV
                        ? 'border-[#4F5D95] bg-[#4F5D95]/15 text-[#4F5D95]'
                        : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                    <span>Miroir V</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'privacy' && (
            <div className="space-y-4">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold text-[var(--sk-muted)]">
                  Masquer un visage ou une plaque
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setPrivacyMode('blur');
                      setTool('privacy');
                    }}
                    className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      privacyMode === 'blur' && tool === 'privacy'
                        ? 'border-[#4F5D95] bg-[#4F5D95]/15 text-[#4F5D95] dark:text-[#A4B3F0]'
                        : 'border-[var(--sk-border)] text-[var(--sk-ink)]'
                    }`}
                  >
                    Flou doux
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPrivacyMode('pixelate');
                      setTool('privacy');
                    }}
                    className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                      privacyMode === 'pixelate' && tool === 'privacy'
                        ? 'border-[#4F5D95] bg-[#4F5D95]/15 text-[#4F5D95] dark:text-[#A4B3F0]'
                        : 'border-[var(--sk-border)] text-[var(--sk-ink)]'
                    }`}
                  >
                    Pixellisation
                  </button>
                </div>

                <SliderRow
                  label="Intensité du masquage"
                  value={privacyStrength}
                  min={2}
                  max={10}
                  onChange={setPrivacyStrength}
                  onReset={() => setPrivacyStrength(6)}
                />

                {tool !== 'privacy' && (
                  <button
                    type="button"
                    onClick={() => setTool('privacy')}
                    className="w-full py-2 rounded-lg bg-[#4F5D95] text-white text-xs font-semibold cursor-pointer"
                  >
                    Activer le tracé sur la photo
                  </button>
                )}

                {photo.masks.length > 0 && (
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-xs text-[var(--sk-muted)]">
                      {photo.masks.length} zone{photo.masks.length > 1 ? 's' : ''} active
                      {photo.masks.length > 1 ? 's' : ''}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onChangePhoto((prev) => ({ ...prev, masks: prev.masks.slice(0, -1) }))
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--sk-border)] text-xs text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <Undo2 className="w-3 h-3" />
                        <span>Annuler</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangePhoto((prev) => ({ ...prev, masks: [] }))}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-red-200 dark:border-red-900 text-xs text-red-600 dark:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Tout retirer</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* EXIF & GPS Strip info */}
              <div className="p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 space-y-2">
                <p className="text-xs font-semibold text-[var(--sk-ink)]">
                  Métadonnées EXIF & GPS
                </p>
                <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                  {photo.exif.hasGps
                    ? 'Des données EXIF et GPS ont été repérées dans le fichier original.'
                    : photo.exif.hasExif
                      ? `Métadonnées appareil détectées${photo.exif.cameraHint ? ` (${photo.exif.cameraHint})` : ''}. Aucune coordonnée GPS repérée.`
                      : 'Aucune métadonnée EXIF ou GPS détectée dans ce fichier.'}
                </p>
                <p className="text-xs text-emerald-700 dark:text-emerald-400 font-medium">
                  Tout export depuis Focale supprime automatiquement 100 % des données EXIF et GPS.
                </p>
                <button
                  type="button"
                  onClick={onOpenExport}
                  className="w-full py-1.5 rounded-lg border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-semibold text-[var(--sk-ink)] cursor-pointer"
                >
                  Exporter une copie propre sans EXIF
                </button>
              </div>
            </div>
          )}

          {tab === 'color' && (
            <div className="space-y-5">
              {/* Harmonic Palette */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[var(--sk-muted)]">
                  Palette harmonique de la photo
                </p>
                <div className="grid grid-cols-5 gap-1.5">
                  {photo.palette.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => void handleCopyHex(hex)}
                      title={`Copier ${hex}`}
                      className="group space-y-1 text-center cursor-pointer"
                    >
                      <div
                        className="h-11 rounded-lg border border-black/10 flex items-center justify-center transition-transform group-hover:scale-105"
                        style={{ backgroundColor: hex }}
                      >
                        {copiedHex === hex && (
                          <Check className="w-4 h-4 text-white drop-shadow" />
                        )}
                      </div>
                      <span className="block font-mono text-[10px] text-[var(--sk-muted)] group-hover:text-[var(--sk-ink)]">
                        {hex}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Eyedropper readout */}
              <div className="space-y-2 pt-3 border-t border-[var(--sk-border)]">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-semibold text-[var(--sk-muted)]">Pipette pixel</p>
                  <button
                    type="button"
                    onClick={() => setTool('eyedropper')}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#4F5D95] dark:text-[#A4B3F0] hover:underline cursor-pointer"
                  >
                    <Pipette className="w-3.5 h-3.5" />
                    <span>Prélever</span>
                  </button>
                </div>
                {pickedColor ? (
                  <div className="p-2.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 flex items-center justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-8 h-8 rounded-lg border border-black/15 shrink-0"
                        style={{ backgroundColor: pickedColor.hex }}
                      />
                      <div className="min-w-0">
                        <p className="font-mono text-xs font-semibold text-[var(--sk-ink)]">
                          {pickedColor.hex}
                        </p>
                        <p className="font-mono text-[11px] text-[var(--sk-muted)] truncate">
                          {pickedColor.rgb}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyHex(pickedColor.hex)}
                      aria-label="Copier le code couleur"
                      className="w-8 h-8 rounded-lg hover:bg-[var(--sk-surface-muted)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <p className="text-xs text-[var(--sk-muted)]">
                    Activez la pipette puis cliquez sur la photo pour lire une teinte exacte.
                  </p>
                )}
              </div>

              {/* Discrete Watermark / Signature */}
              <div className="space-y-3 pt-3 border-t border-[var(--sk-border)]">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sk-muted)]">
                    <Type className="w-3.5 h-3.5" />
                    <span>Signature / Filigrane</span>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onChangePhoto((prev) => ({
                        ...prev,
                        watermark: {
                          ...prev.watermark,
                          enabled: !prev.watermark.enabled,
                          text: prev.watermark.text || '© Focale',
                        },
                      }))
                    }
                    className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                      photo.watermark.enabled
                        ? 'bg-[#4F5D95] text-white'
                        : 'border border-[var(--sk-border)] text-[var(--sk-muted)]'
                    }`}
                  >
                    {photo.watermark.enabled ? 'Actif' : 'Désactivé'}
                  </button>
                </div>

                {photo.watermark.enabled && (
                  <div className="space-y-2.5">
                    <input
                      type="text"
                      value={photo.watermark.text}
                      onChange={(e) =>
                        onChangePhoto((prev) => ({
                          ...prev,
                          watermark: { ...prev.watermark, text: e.target.value },
                        }))
                      }
                      placeholder="Ex : © Mon nom · 2026"
                      className="w-full px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#4F5D95]"
                    />
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'bl', label: 'Bas gauche' },
                          { id: 'bc', label: 'Bas centre' },
                          { id: 'br', label: 'Bas droite' },
                        ] as const
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() =>
                            onChangePhoto((prev) => ({
                              ...prev,
                              watermark: { ...prev.watermark, position: pos.id },
                            }))
                          }
                          className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            photo.watermark.position === pos.id
                              ? 'border-[#4F5D95] bg-[#4F5D95]/15 text-[#4F5D95]'
                              : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>
                    <SliderRow
                      label="Opacité"
                      value={Math.round(photo.watermark.opacity * 100)}
                      min={15}
                      max={90}
                      unit="%"
                      onChange={(v) =>
                        onChangePhoto((prev) => ({
                          ...prev,
                          watermark: { ...prev.watermark, opacity: v / 100 },
                        }))
                      }
                      onReset={() =>
                        onChangePhoto((prev) => ({
                          ...prev,
                          watermark: { ...prev.watermark, opacity: 0.55 },
                        }))
                      }
                    />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
