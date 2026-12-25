import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  Frame as FrameIcon,
  GalleryHorizontalEnd,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  buildPanoramicZip,
  canvasToBlob,
  renderPhotoToCanvas,
  resizeCanvasHighQuality,
  slicePanoramicSlides,
} from './photoEngine';
import { formatBytes } from './storage';
import type {
  ExportFormat,
  FocalePhoto,
  FrameStyleId,
  FrameToneId,
} from './types';

// ---------- 1. FRAMES STUDIO VIEW ----------

interface FramesStudioViewProps {
  photo: FocalePhoto;
  imageEl: HTMLImageElement;
  onChangePhoto: (updater: (prev: FocalePhoto) => FocalePhoto) => void;
  onOpenExport: () => void;
}

type FrameFamily = 'all' | 'classic' | 'paper' | 'graphic';

interface FrameStyleDef {
  id: FrameStyleId;
  label: string;
  desc: string;
  family: Exclude<FrameFamily, 'all'>;
}

const FRAME_STYLES: FrameStyleDef[] = [
  // Classiques
  { id: 'none', label: 'Sans cadre', desc: 'Photo plein cadre sans marge.', family: 'classic' },
  { id: 'gallery', label: 'Passe-partout Galerie', desc: 'Marge musée avec filet fin et légende.', family: 'classic' },
  { id: 'polaroid', label: 'Polaroid daté', desc: 'Bande blanche inférieure façon tirage instantané.', family: 'classic' },
  { id: 'film', label: 'Pellicule 35mm', desc: 'Bande noire perforée avec marquage ambré.', family: 'classic' },
  { id: 'palette', label: 'Bande Palette', desc: 'Affiche les 5 teintes harmoniques extraites.', family: 'classic' },

  // Papiers & Découpes
  { id: 'torn', label: 'Papier déchiré', desc: 'Bordures organiques déchirées à la main.', family: 'paper' },
  { id: 'burned', label: 'Papier brûlé', desc: 'Bords roussis sépia façon tirage ancien.', family: 'paper' },
  { id: 'wave', label: 'Vague douce', desc: 'Découpe ondulée organique tout autour.', family: 'paper' },
  { id: 'stamp', label: 'Timbre-poste', desc: 'Bordure dentelée avec tampon postal.', family: 'paper' },
  { id: 'washi', label: 'Scotch Washi', desc: 'Photo maintenue aux coins par du ruban.', family: 'paper' },

  // Graphiques & Alternatifs
  { id: 'stitch', label: 'Pointillés Couture', desc: 'Double cadre surpiqué façon carnet cousu.', family: 'graphic' },
  { id: 'zigzag', label: 'En pics / Zig-zag', desc: 'Découpe crantée géométrique très graphique.', family: 'graphic' },
  { id: 'punk', label: 'Punk / Fanzine', desc: 'Découpe inclinée, trame et ruban adhésif.', family: 'graphic' },
  { id: 'artdeco', label: 'Art Déco', desc: 'Double filet doré et coins architecturaux.', family: 'graphic' },
  { id: 'arch', label: 'Arche', desc: 'Fenêtre en arche plein cintre façon galerie.', family: 'graphic' },
  { id: 'neon', label: 'Néon double halo', desc: 'Double liseré lumineux cyan & magenta sur noir.', family: 'graphic' },
];

const FRAME_LABEL_MAP: Record<FrameStyleId, string> = FRAME_STYLES.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<FrameStyleId, string>,
);

const FRAME_TONES: { id: FrameToneId; label: string; swatch: string }[] = [
  { id: 'white', label: 'Blanc pur', swatch: '#FFFFFF' },
  { id: 'cream', label: 'Crème musée', swatch: '#F7F3EA' },
  { id: 'obsidian', label: 'Noir galerie', swatch: '#161618' },
  { id: 'harmonic', label: 'Teinte photo', swatch: '#4F5D95' },
];

function FrameMiniPicto({ style }: { style: FrameStyleId }) {
  switch (style) {
    case 'none':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="22" height="18" rx="2" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.4" />
        </svg>
      );
    case 'gallery':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="20" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
          <rect x="6" y="5" width="16" height="12" fill="currentColor" fillOpacity="0.25" stroke="currentColor" strokeWidth="1" />
        </svg>
      );
    case 'polaroid':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="4" y="2" width="20" height="20" rx="1.2" stroke="currentColor" strokeWidth="1.3" />
          <rect x="6.5" y="4.5" width="15" height="11.5" fill="currentColor" fillOpacity="0.28" />
          <line x1="9" y1="19" x2="19" y2="19" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );
    case 'film':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="2" y="3" width="24" height="18" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
          <rect x="7" y="5.5" width="14" height="13" fill="currentColor" fillOpacity="0.28" />
          <path d="M4.5 6v2M4.5 11v2M4.5 16v2M23.5 6v2M23.5 11v2M23.5 16v2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'palette':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="3" y="2" width="22" height="20" rx="1.5" stroke="currentColor" strokeWidth="1.3" />
          <rect x="5.5" y="4.5" width="17" height="11" fill="currentColor" fillOpacity="0.24" />
          <circle cx="8" cy="18.5" r="1.4" fill="currentColor" />
          <circle cx="12" cy="18.5" r="1.4" fill="currentColor" fillOpacity="0.7" />
          <circle cx="16" cy="18.5" r="1.4" fill="currentColor" fillOpacity="0.45" />
          <circle cx="20" cy="18.5" r="1.4" fill="currentColor" fillOpacity="0.25" />
        </svg>
      );
    case 'torn':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M4 4l3 1 3-1.2 4 1.1 3-1 4 1 3-0.8-0.6 4 0.8 4-0.9 4 0.7 3.8-4-1-3 1.1-4-1.2-3 1-3-1-3 0.9 0.7-4-0.8-4 0.8-4z"
            fill="currentColor"
            fillOpacity="0.18"
            stroke="currentColor"
            strokeWidth="1.3"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'burned':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M4 5c3-2 7-1 10-2s8 0 10 2c1 4 0 9 1 13-3 2-7 1-11 2s-8 0-10-2c-1-4 0-9 0-13z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="2.1"
          />
          <rect x="7" y="7" width="14" height="10" fill="currentColor" fillOpacity="0.25" />
        </svg>
      );
    case 'wave':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M4 5q2.5-2 5 0t5 0 5 0 5 0q2 3 0 6t0 6q-2.5 2-5 0t-5 0-5 0-5 0q-2-3 0-6t0-6z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.35"
          />
        </svg>
      );
    case 'stamp':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="3" y="3" width="22" height="18" rx="1" stroke="currentColor" strokeWidth="1.4" strokeDasharray="2.2 2" />
          <rect x="6.5" y="6" width="15" height="12" fill="currentColor" fillOpacity="0.25" />
        </svg>
      );
    case 'washi':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="5" y="5" width="18" height="14" fill="currentColor" fillOpacity="0.22" stroke="currentColor" strokeWidth="1.2" />
          <path d="M3 8l5-5M20 3l5 5M3 16l5 5M20 21l5-5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'stitch':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="2.5" y="2.5" width="23" height="19" rx="2" stroke="currentColor" strokeWidth="1.2" />
          <rect x="5.5" y="5.5" width="17" height="13" rx="1" stroke="currentColor" strokeWidth="1.2" strokeDasharray="3 2" fill="currentColor" fillOpacity="0.16" />
        </svg>
      );
    case 'zigzag':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <path
            d="M3 5l2.5-2.5L8 5l2.5-2.5L13 5l2.5-2.5L18 5l2.5-2.5L23 5l2-2v18l-2-2-2.5 2.5L18 19l-2.5 2.5L13 19l-2.5 2.5L8 19l-2.5 2.5L3 19z"
            fill="currentColor"
            fillOpacity="0.2"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'punk':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect
            x="5"
            y="5"
            width="18"
            height="14"
            transform="rotate(-5 14 12)"
            fill="currentColor"
            fillOpacity="0.24"
            stroke="currentColor"
            strokeWidth="1.6"
          />
          <line x1="9" y1="3" x2="19" y2="5" stroke="currentColor" strokeWidth="2.4" />
        </svg>
      );
    case 'artdeco':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <path d="M5 2h18v3h3v14h-3v3H5v-3H2V5h3z" stroke="currentColor" strokeWidth="1.3" />
          <rect x="7" y="6" width="14" height="12" fill="currentColor" fillOpacity="0.24" stroke="currentColor" strokeWidth="0.9" />
        </svg>
      );
    case 'arch':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="3" y="2" width="22" height="20" rx="1.5" stroke="currentColor" strokeWidth="1.2" />
          <path d="M8 20v-8a6 6 0 0 1 12 0v8z" fill="currentColor" fillOpacity="0.28" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case 'neon':
      return (
        <svg viewBox="0 0 28 24" className="w-7 h-6 shrink-0" fill="none" aria-hidden="true">
          <rect x="2.5" y="2.5" width="23" height="19" rx="2" stroke="currentColor" strokeWidth="1.2" strokeOpacity="0.55" />
          <rect x="5.5" y="5.5" width="17" height="13" rx="1.5" stroke="currentColor" strokeWidth="1.8" fill="currentColor" fillOpacity="0.2" />
        </svg>
      );
  }
}

export function FramesStudioView({
  photo,
  imageEl,
  onChangePhoto,
  onOpenExport,
}: FramesStudioViewProps) {
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [family, setFamily] = useState<FrameFamily>('all');

  const visibleFrames = useMemo(
    () => (family === 'all' ? FRAME_STYLES : FRAME_STYLES.filter((f) => f.family === family)),
    [family],
  );

  useEffect(() => {
    const rendered = renderPhotoToCanvas({
      img: imageEl,
      adjustments: photo.adjustments,
      masks: photo.masks,
      watermark: photo.watermark,
      stylize: photo.stylize,
      frame: photo.frame,
      palette: photo.palette,
      maxSide: photo.stylize && photo.stylize.effect !== 'none' ? 920 : 1100,
    });
    const target = previewCanvasRef.current;
    if (target) {
      target.width = rendered.width;
      target.height = rendered.height;
      target.getContext('2d')?.drawImage(rendered, 0, 0);
    }
  }, [imageEl, photo.adjustments, photo.masks, photo.watermark, photo.stylize, photo.frame, photo.palette]);

  const hideTonePicker =
    photo.frame.style === 'film' || photo.frame.style === 'neon' || photo.frame.style === 'none';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-8 rounded-2xl border border-[var(--sk-border)] bg-[#141518] p-6 flex flex-col items-center justify-center min-h-[460px] gap-3">
        <canvas
          ref={previewCanvasRef}
          className="max-w-full max-h-[62vh] w-auto h-auto rounded-xs shadow-2xl"
        />
        <p className="text-[11px] text-white/60">
          Style actif : <span className="text-white font-medium">{FRAME_LABEL_MAP[photo.frame.style]}</span>
        </p>
      </div>

      <aside className="lg:col-span-4 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FrameIcon className="w-4 h-4 text-[#4F5D95]" />
            <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
              Cadres & Découpes ({FRAME_STYLES.length})
            </h2>
          </div>
        </div>

        {/* Category filter */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-[var(--sk-surface-muted)]">
          {(
            [
              { id: 'all', label: 'Tout' },
              { id: 'classic', label: 'Classiques' },
              { id: 'paper', label: 'Papiers' },
              { id: 'graphic', label: 'Créatifs' },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFamily(cat.id)}
              className={`py-1.5 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                family === cat.id
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs font-semibold'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* Scrollable 16-frame grid */}
        <div className="grid grid-cols-2 gap-1.5 max-h-[300px] overflow-y-auto pr-0.5">
          {visibleFrames.map((item) => {
            const active = photo.frame.style === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.desc}
                onClick={() =>
                  onChangePhoto((prev) => ({
                    ...prev,
                    frame: { ...prev.frame, style: item.id },
                  }))
                }
                className={`text-left p-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-2 ${
                  active
                    ? 'border-[#4F5D95] bg-[#4F5D95]/12 text-[#4F5D95] dark:text-[#A4B3F0]'
                    : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                }`}
              >
                <FrameMiniPicto style={item.id} />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--sk-ink)] truncate">
                    {item.label}
                  </p>
                  <p className="text-[10px] text-[var(--sk-muted)] line-clamp-1">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        {photo.frame.style !== 'none' && (
          <div className="space-y-3.5 pt-3 border-t border-[var(--sk-border)]">
            {!hideTonePicker && (
              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[var(--sk-muted)]">Teinte du fond</p>
                <div className="grid grid-cols-2 gap-1.5">
                  {FRAME_TONES.map((tone) => {
                    const active = photo.frame.tone === tone.id;
                    const swatch =
                      tone.id === 'harmonic' && photo.palette[0] ? photo.palette[0] : tone.swatch;
                    return (
                      <button
                        key={tone.id}
                        type="button"
                        onClick={() =>
                          onChangePhoto((prev) => ({
                            ...prev,
                            frame: { ...prev.frame, tone: tone.id },
                          }))
                        }
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                          active
                            ? 'border-[#4F5D95] bg-[#4F5D95]/10 text-[var(--sk-ink)]'
                            : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                          style={{ backgroundColor: swatch }}
                        />
                        <span className="truncate">{tone.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {photo.frame.style !== 'palette' && (
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--sk-muted)]">Légende</span>
                  <input
                    type="text"
                    value={photo.frame.caption}
                    onChange={(e) =>
                      onChangePhoto((prev) => ({
                        ...prev,
                        frame: { ...prev.frame, caption: e.target.value },
                      }))
                    }
                    placeholder="Ex : Finistère"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#4F5D95]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-medium text-[var(--sk-muted)]">Date / note</span>
                  <input
                    type="text"
                    value={photo.frame.dateText}
                    onChange={(e) =>
                      onChangePhoto((prev) => ({
                        ...prev,
                        frame: { ...prev.frame, dateText: e.target.value },
                      }))
                    }
                    placeholder="Août 2026"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#4F5D95]"
                  />
                </label>
              </div>
            )}

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--sk-muted)]">Épaisseur des marges</span>
                <span className="font-mono text-[11px] tabular-nums">
                  {Math.round(photo.frame.paddingScale * 100)} %
                </span>
              </div>
              <input
                type="range"
                min={70}
                max={140}
                value={Math.round(photo.frame.paddingScale * 100)}
                onChange={(e) =>
                  onChangePhoto((prev) => ({
                    ...prev,
                    frame: { ...prev.frame, paddingScale: Number(e.target.value) / 100 },
                  }))
                }
                className="w-full accent-[#4F5D95] cursor-pointer"
              />
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={onOpenExport}
          className="w-full py-2.5 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>Exporter cette photo encadrée</span>
        </button>
      </aside>
    </div>
  );
}

// ---------- 2. PANORAMIC SLICER VIEW ----------

interface PanoramicStudioViewProps {
  photo: FocalePhoto;
  imageEl: HTMLImageElement;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function PanoramicStudioView({
  photo,
  imageEl,
  onNotify,
}: PanoramicStudioViewProps) {
  const [slideCount, setSlideCount] = useState<2 | 3 | 4>(3);
  const [slideRatio, setSlideRatio] = useState<'4:5' | '1:1'>('4:5');
  const [exportingZip, setExportingZip] = useState(false);

  const slidePreviews = useMemo(() => {
    const base = renderPhotoToCanvas({
      img: imageEl,
      adjustments: { ...photo.adjustments, cropRatio: 'original' },
      masks: photo.masks,
      watermark: photo.watermark,
      stylize: photo.stylize,
      maxSide: 1600,
    });
    const slices = slicePanoramicSlides(base, slideCount, slideRatio);
    return slices.map((canvas, idx) => ({
      index: idx + 1,
      canvas,
      dataUrl: canvas.toDataURL('image/jpeg', 0.85),
    }));
  }, [imageEl, photo.adjustments, photo.masks, photo.watermark, photo.stylize, slideCount, slideRatio]);

  const handleDownloadSlide = async (canvas: HTMLCanvasElement, index: number) => {
    const blob = await canvasToBlob(canvas, 'image/jpeg', 0.93);
    const url = URL.createObjectURL(blob);
    const slug = photo.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'panorama'}-slide-${index}.jpg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handleDownloadAllZip = async () => {
    setExportingZip(true);
    try {
      const zipBlob = await buildPanoramicZip(
        slidePreviews.map((s) => s.canvas),
        photo.name,
      );
      const url = URL.createObjectURL(zipBlob);
      const slug = photo.name.replace(/\.[^.]+$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug || 'panorama'}-${slideCount}-slides.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify(`Carrousel panoramique (${slideCount} slides) téléchargé en ZIP.`, 'success');
    } catch {
      onNotify('Impossible de créer l’archive ZIP.', 'error');
    } finally {
      setExportingZip(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--sk-ink)] flex items-center gap-2">
            <GalleryHorizontalEnd className="w-4 h-4 text-[#4F5D95]" />
            <span>Découpe panoramique sans raccord</span>
          </h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Découpez votre photo retouchée en plusieurs vues continues prêtes à swiper sur Instagram ou LinkedIn.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleDownloadAllZip()}
          disabled={exportingZip}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
        >
          <Download className="w-4 h-4" />
          <span>{exportingZip ? 'Création du ZIP…' : `Télécharger les ${slideCount} slides (.zip)`}</span>
        </button>
      </div>

      {/* Controls */}
      <div className="p-4 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--sk-muted)]">Nombre de vues :</span>
          <div className="inline-flex p-0.5 rounded-lg bg-[var(--sk-surface-muted)]">
            {([2, 3, 4] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setSlideCount(n)}
                className={`px-3 py-1 rounded-md text-xs font-semibold cursor-pointer ${
                  slideCount === n
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {n} slides
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[var(--sk-muted)]">Format par slide :</span>
          <div className="inline-flex p-0.5 rounded-lg bg-[var(--sk-surface-muted)]">
            {(
              [
                { id: '4:5', label: '4:5 Portrait (1080×1350)' },
                { id: '1:1', label: '1:1 Carré (1080×1080)' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setSlideRatio(r.id)}
                className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  slideRatio === r.id
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Seamless Preview Strip */}
      <div className="rounded-2xl border border-[var(--sk-border)] bg-[#141518] p-5 md:p-7">
        <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${slideCount}, minmax(0, 1fr))` }}>
          {slidePreviews.map((slide) => (
            <div key={slide.index} className="group relative overflow-hidden rounded-md bg-black">
              <img
                src={slide.dataUrl}
                alt={`Vue panoramique ${slide.index}`}
                className="w-full h-auto block"
              />
              <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/75 to-transparent flex items-center justify-between text-white">
                <span className="font-mono text-[11px] font-semibold">
                  {slide.index}/{slideCount}
                </span>
                <button
                  type="button"
                  onClick={() => void handleDownloadSlide(slide.canvas, slide.index)}
                  title={`Télécharger la slide ${slide.index}`}
                  className="px-2 py-1 rounded-md bg-white/15 hover:bg-white/25 text-[11px] font-medium cursor-pointer"
                >
                  JPG
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------- 3. CONTROLLED EXPORT & COMPRESSION MODAL ----------

interface ExportPhotoModalProps {
  photo: FocalePhoto;
  imageEl: HTMLImageElement;
  onClose: () => void;
  onSendToEsquisse: (blob: Blob, filename: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const SCALE_OPTIONS: { factor: number; label: string; kind: 'down' | 'orig' | 'up' }[] = [
  { factor: 0.25, label: '÷4', kind: 'down' },
  { factor: 1 / 3, label: '÷3', kind: 'down' },
  { factor: 0.5, label: '÷2', kind: 'down' },
  { factor: 1, label: '1×', kind: 'orig' },
  { factor: 2, label: '×2', kind: 'up' },
  { factor: 3, label: '×3', kind: 'up' },
];

export function ExportPhotoModal({
  photo,
  imageEl,
  onClose,
  onSendToEsquisse,
  onNotify,
}: ExportPhotoModalProps) {
  const [format, setFormat] = useState<ExportFormat>('image/jpeg');
  const [quality, setQuality] = useState(92);
  const [scaleFactor, setScaleFactor] = useState<number>(1);
  const [preserveSharpness, setPreserveSharpness] = useState<boolean>(true);
  const [includeFrame, setIncludeFrame] = useState(photo.frame.style !== 'none');
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [outputDims, setOutputDims] = useState<{ w: number; h: number }>({
    w: photo.width,
    h: photo.height,
  });
  const [working, setWorking] = useState(false);

  const buildCurrentBlob = async (): Promise<{ blob: Blob; w: number; h: number }> => {
    const baseCanvas = renderPhotoToCanvas({
      img: imageEl,
      adjustments: photo.adjustments,
      masks: photo.masks,
      watermark: photo.watermark,
      stylize: photo.stylize,
      frame: includeFrame ? photo.frame : undefined,
      palette: photo.palette,
    });
    const finalCanvas = resizeCanvasHighQuality(baseCanvas, scaleFactor, preserveSharpness, 6000);
    const blob = await canvasToBlob(finalCanvas, format, quality / 100);
    return { blob, w: finalCanvas.width, h: finalCanvas.height };
  };

  // Debounced live file size estimator
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      void buildCurrentBlob()
        .then(({ blob, w, h }) => {
          if (!active) return;
          setEstimatedBytes(blob.size);
          setOutputDims({ w, h });
        })
        .catch(() => {
          if (active) setEstimatedBytes(null);
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [format, quality, scaleFactor, preserveSharpness, includeFrame, photo]);

  const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
  const outName = `${photo.name.replace(/\.[^.]+$/, '')}-focale.${ext}`;

  const handleDownload = async () => {
    setWorking(true);
    try {
      const { blob } = await buildCurrentBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = outName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onNotify(`Photo exportée (${formatBytes(blob.size)}, sans EXIF/GPS).`, 'success');
      onClose();
    } catch {
      onNotify('Erreur pendant l’export de la photo.', 'error');
    } finally {
      setWorking(false);
    }
  };

  const handleTransferToEsquisse = async () => {
    setWorking(true);
    try {
      const { blob } = await buildCurrentBlob();
      onSendToEsquisse(blob, outName);
      onClose();
    } catch {
      onNotify('Impossible de préparer la photo pour Esquisse.', 'error');
    } finally {
      setWorking(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Exporter la photo"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-2xl p-5 space-y-5"
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--sk-ink)]">
            Exporter la photo
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {/* Format */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[var(--sk-muted)]">Format</p>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'image/jpeg', label: 'JPEG' },
                  { id: 'image/webp', label: 'WebP (léger)' },
                  { id: 'image/png', label: 'PNG (sans perte)' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFormat(f.id)}
                  className={`py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                    format === f.id
                      ? 'border-[#4F5D95] bg-[#4F5D95]/15 text-[#4F5D95] dark:text-[#A4B3F0]'
                      : 'border-[var(--sk-border)] text-[var(--sk-ink)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* High-Quality Scale Resize (÷4 to ×3) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[var(--sk-muted)]">
                Redimensionner (réduire ou agrandir)
              </span>
              <span className="text-[11px] text-[var(--sk-muted)]">
                {scaleFactor < 1
                  ? 'Réduction nette'
                  : scaleFactor > 1
                    ? 'Agrandissement HD'
                    : 'Taille d’origine'}
              </span>
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {SCALE_OPTIONS.map((opt) => {
                const active = Math.abs(scaleFactor - opt.factor) < 0.01;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => setScaleFactor(opt.factor)}
                    className={`py-2 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      active
                        ? 'border-[#4F5D95] bg-[#4F5D95] text-white'
                        : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {Math.abs(scaleFactor - 1) > 0.01 && (
              <div className="space-y-1.5">
                <label className="flex items-center gap-2 text-xs text-[var(--sk-ink)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preserveSharpness}
                    onChange={(e) => setPreserveSharpness(e.target.checked)}
                    className="accent-[#4F5D95]"
                  />
                  <span>Netteté HD multi-paliers (contours préservés)</span>
                </label>
                <p className="text-[11px] text-[var(--sk-muted)]">
                  {scaleFactor < 1
                    ? 'Réduction progressive par paliers pour conserver un piqué maximal sans crénelage.'
                    : 'Agrandissement progressif avec accentuation douce des contours (plafonné à 6000 px max).'}
                </p>
              </div>
            )}
          </div>

          {/* Quality slider */}
          {format !== 'image/png' && (
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--sk-muted)]">Qualité & compression</span>
                <span className="font-mono font-semibold tabular-nums">{quality} %</span>
              </div>
              <input
                type="range"
                min={50}
                max={100}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="w-full accent-[#4F5D95] cursor-pointer"
              />
            </div>
          )}

          {photo.frame.style !== 'none' && (
            <label className="flex items-center gap-2 text-xs text-[var(--sk-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={includeFrame}
                onChange={(e) => setIncludeFrame(e.target.checked)}
                className="accent-[#4F5D95]"
              />
              <span>Inclure le cadre actif ({FRAME_LABEL_MAP[photo.frame.style]})</span>
            </label>
          )}

          {/* Output weight summary */}
          <div className="p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 space-y-1.5 text-xs">
            <div className="flex items-center justify-between tabular-nums">
              <span className="text-[var(--sk-muted)]">Sortie estimée</span>
              <span className="font-mono font-semibold text-[var(--sk-ink)]">
                {outputDims.w} × {outputDims.h} px ·{' '}
                {estimatedBytes !== null ? formatBytes(estimatedBytes) : 'calcul…'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
              <span>Données EXIF & GPS supprimées automatiquement</span>
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2 pt-1">
          <button
            type="button"
            onClick={() => void handleTransferToEsquisse()}
            disabled={working}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border border-[var(--sk-border-strong)] hover:bg-[var(--sk-surface-muted)] text-xs font-semibold text-[var(--sk-ink)] disabled:opacity-50 cursor-pointer"
          >
            <span>Envoyer dans Esquisse</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={working}
            className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{working ? 'Export…' : 'Télécharger'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
