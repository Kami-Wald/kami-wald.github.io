import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  RotateCcw,
  Save,
  Sparkles,
} from 'lucide-react';
import { canvasToBlob, renderPhotoToCanvas } from './photoEngine';
import {
  DEFAULT_STYLIZE,
  type FocalePhoto,
  type StylizeConfig,
  type StylizeEffectId,
} from './types';

type StylizeFamily = 'all' | 'draw' | 'retro' | 'distort' | 'blur';

interface StylizeEffectDef {
  id: StylizeEffectId;
  label: string;
  desc: string;
  family: Exclude<StylizeFamily, 'all'> | 'none';
  swatch: [string, string];
  intensityLabel: string;
  scaleLabel: string;
  defaultIntensity?: number;
  defaultScale?: number;
}

const STYLIZE_EFFECTS: StylizeEffectDef[] = [
  {
    id: 'none',
    label: 'Aucun effet',
    desc: 'Photo normale sans stylisation.',
    family: 'none',
    swatch: ['#94A3B8', '#E2E8F0'],
    intensityLabel: 'Intensité',
    scaleLabel: 'Échelle',
  },
  // Dessin & BD (6)
  {
    id: 'manga',
    label: 'Manga & Trame',
    desc: 'Encre noire, contours nets et trame japonaise.',
    family: 'draw',
    swatch: ['#121318', '#FAF9F5'],
    intensityLabel: 'Force de l’encrage',
    scaleLabel: 'Taille de la trame',
    defaultIntensity: 68,
    defaultScale: 45,
  },
  {
    id: 'comic',
    label: 'Bande dessinée',
    desc: 'Couleurs en aplats vifs et contours encrés.',
    family: 'draw',
    swatch: ['#2563EB', '#FACC15'],
    intensityLabel: 'Contours & contraste',
    scaleLabel: 'Simplification des aplats',
    defaultIntensity: 65,
    defaultScale: 48,
  },
  {
    id: 'pastel',
    label: 'Pastel doux',
    desc: 'Rendu craie poudrée et grain papier délicat.',
    family: 'draw',
    swatch: ['#F9A8D4', '#BAE6FD'],
    intensityLabel: 'Douceur crayeuse',
    scaleLabel: 'Grain & fondu',
    defaultIntensity: 68,
    defaultScale: 52,
  },
  {
    id: 'sketch',
    label: 'Croquis crayon',
    desc: 'Mine graphite et hachures sur papier carnet.',
    family: 'draw',
    swatch: ['#3F3F46', '#F3EFE6'],
    intensityLabel: 'Appui du crayon',
    scaleLabel: 'Finesse des hachures',
    defaultIntensity: 70,
    defaultScale: 50,
  },
  {
    id: 'child',
    label: 'Dessin d’enfant',
    desc: 'Gros coups de feutre et craies grasses naïves.',
    family: 'draw',
    swatch: ['#EF4444', '#FACC15'],
    intensityLabel: 'Énergie du tracé',
    scaleLabel: 'Épaisseur des traits',
    defaultIntensity: 72,
    defaultScale: 48,
  },
  {
    id: 'engraving',
    label: 'Gravure',
    desc: 'Lignes de linogravure façon estampe ancienne.',
    family: 'draw',
    swatch: ['#1B1A18', '#EFE6D2'],
    intensityLabel: 'Profondeur de l’encre',
    scaleLabel: 'Espacement des lignes',
    defaultIntensity: 68,
    defaultScale: 45,
  },

  // Rétro & Pixels (4)
  {
    id: 'pixel',
    label: 'Pixel Art',
    desc: 'Gros pixels nets et palette rétro vibrante.',
    family: 'retro',
    swatch: ['#7C3AED', '#22D3EE'],
    intensityLabel: 'Palette rétro',
    scaleLabel: 'Taille des pixels',
    defaultIntensity: 65,
    defaultScale: 42,
  },
  {
    id: 'gameboy',
    label: 'Console 4 verts',
    desc: 'Écran portable 1989 en 4 nuances olive.',
    family: 'retro',
    swatch: ['#0F380F', '#9BBC0F'],
    intensityLabel: 'Tramage rétro',
    scaleLabel: 'Taille des pixels',
    defaultIntensity: 70,
    defaultScale: 40,
  },
  {
    id: 'popart',
    label: 'Pop Art',
    desc: 'Sérigraphie 4 couleurs façon affiche Warhol.',
    family: 'retro',
    swatch: ['#EC4899', '#FDE047'],
    intensityLabel: 'Contraste sérigraphie',
    scaleLabel: 'Palette Pop Art',
    defaultIntensity: 65,
    defaultScale: 20,
  },
  {
    id: 'mosaic',
    label: 'Mosaïque / Vitrail',
    desc: 'Carreaux lumineux sertis de joints sombres.',
    family: 'retro',
    swatch: ['#0D9488', '#F59E0B'],
    intensityLabel: 'Épaisseur des joints',
    scaleLabel: 'Taille des carreaux',
    defaultIntensity: 55,
    defaultScale: 45,
  },

  // Déformations (4)
  {
    id: 'wave',
    label: 'Vague liquide',
    desc: 'Ondulation fluide qui traverse la photo.',
    family: 'distort',
    swatch: ['#0284C7', '#7DD3FC'],
    intensityLabel: 'Amplitude de la vague',
    scaleLabel: 'Fréquence des ondes',
    defaultIntensity: 60,
    defaultScale: 45,
  },
  {
    id: 'swirl',
    label: 'Tourbillon',
    desc: 'Spirale artistique centrée sur l’image.',
    family: 'distort',
    swatch: ['#4F46E5', '#C084FC'],
    intensityLabel: 'Force de rotation',
    scaleLabel: 'Rayon du tourbillon',
    defaultIntensity: 55,
    defaultScale: 60,
  },
  {
    id: 'glitch',
    label: 'Glitch RVB',
    desc: 'Décalage chromatique et bandes numériques.',
    family: 'distort',
    swatch: ['#EF4444', '#06B6D4'],
    intensityLabel: 'Décalage RVB',
    scaleLabel: 'Nombre de coupures',
    defaultIntensity: 60,
    defaultScale: 50,
  },
  {
    id: 'kaleido',
    label: 'Kaléidoscope',
    desc: 'Miroir géométrique en rosace hypnotique.',
    family: 'distort',
    swatch: ['#9333EA', '#F43F5E'],
    intensityLabel: 'Angle du miroir',
    scaleLabel: 'Nombre de facettes',
    defaultIntensity: 50,
    defaultScale: 45,
  },

  // Flous créatifs (4)
  {
    id: 'motion',
    label: 'Flou de mouvement',
    desc: 'Filé dynamique façon photo en vitesse.',
    family: 'blur',
    swatch: ['#334155', '#94A3B8'],
    intensityLabel: 'Vitesse du filé',
    scaleLabel: 'Direction du mouvement',
    defaultIntensity: 60,
    defaultScale: 50,
  },
  {
    id: 'radial',
    label: 'Flou zoom radial',
    desc: 'Effet d’accélération focalisé vers le centre.',
    family: 'blur',
    swatch: ['#1E3A8A', '#60A5FA'],
    intensityLabel: 'Force du zoom',
    scaleLabel: 'Portée de l’élan',
    defaultIntensity: 65,
    defaultScale: 55,
  },
  {
    id: 'tiltshift',
    label: 'Effet Maquette',
    desc: 'Bande nette centrale et flou miniature.',
    family: 'blur',
    swatch: ['#059669', '#A7F3D0'],
    intensityLabel: 'Profondeur du flou',
    scaleLabel: 'Hauteur de la zone nette',
    defaultIntensity: 70,
    defaultScale: 50,
  },
  {
    id: 'dreamy',
    label: 'Halo rêveur',
    desc: 'Lueur douce cinéma façon effet Orton.',
    family: 'blur',
    swatch: ['#D97706', '#FEF3C7'],
    intensityLabel: 'Éclat du halo',
    scaleLabel: 'Diffusion lumineuse',
    defaultIntensity: 68,
    defaultScale: 52,
  },
];

export const STYLIZE_LABEL_MAP: Record<StylizeEffectId, string> = STYLIZE_EFFECTS.reduce(
  (acc, item) => {
    acc[item.id] = item.label;
    return acc;
  },
  {} as Record<StylizeEffectId, string>,
);

interface StylizeStudioViewProps {
  photo: FocalePhoto;
  imageEl: HTMLImageElement;
  onChangePhoto: (updater: (prev: FocalePhoto) => FocalePhoto) => void;
  onCopyLook: () => void;
  onSaveToLibrary: (blob: Blob, filename: string) => Promise<void>;
  onOpenExport: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

export function StylizeStudioView({
  photo,
  imageEl,
  onChangePhoto,
  onCopyLook,
  onSaveToLibrary,
  onOpenExport,
  onNotify,
}: StylizeStudioViewProps) {
  const [family, setFamily] = useState<StylizeFamily>('all');
  const [showUnstylized, setShowUnstylized] = useState(false);
  const [savingCopy, setSavingCopy] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const stylize: StylizeConfig = photo.stylize ?? DEFAULT_STYLIZE;

  const activeDef = useMemo(
    () => STYLIZE_EFFECTS.find((e) => e.id === stylize.effect) ?? STYLIZE_EFFECTS[0],
    [stylize.effect],
  );

  const visibleEffects = useMemo(
    () =>
      family === 'all'
        ? STYLIZE_EFFECTS
        : STYLIZE_EFFECTS.filter((e) => e.family === 'none' || e.family === family),
    [family],
  );

  const updateStylize = (patch: Partial<StylizeConfig>) => {
    onChangePhoto((prev) => ({
      ...prev,
      stylize: {
        ...(prev.stylize ?? DEFAULT_STYLIZE),
        ...patch,
      },
    }));
  };

  // Render live preview (maxSide 880px keeps all 18 pixel shaders smooth and responsive)
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const rendered = renderPhotoToCanvas({
        img: imageEl,
        adjustments: photo.adjustments,
        masks: photo.masks,
        watermark: photo.watermark,
        stylize: showUnstylized ? undefined : stylize,
        maxSide: 880,
      });
      const target = previewCanvasRef.current;
      if (target) {
        target.width = rendered.width;
        target.height = rendered.height;
        target.getContext('2d')?.drawImage(rendered, 0, 0);
      }
    }, 24);

    return () => {
      window.clearTimeout(timer);
    };
  }, [imageEl, photo.adjustments, photo.masks, photo.watermark, stylize, showUnstylized]);

  const handleSaveCopy = async () => {
    if (stylize.effect === 'none') {
      onNotify('Choisissez d’abord un effet de stylisation.', 'info');
      return;
    }
    setSavingCopy(true);
    try {
      const hiRes = renderPhotoToCanvas({
        img: imageEl,
        adjustments: photo.adjustments,
        masks: photo.masks,
        watermark: photo.watermark,
        stylize,
        maxSide: 2200,
      });
      const blob = await canvasToBlob(hiRes, 'image/jpeg', 0.93);
      const baseName = photo.name.replace(/\.[^.]+$/, '');
      await onSaveToLibrary(blob, `${baseName} · ${activeDef.label}.jpg`);
    } catch {
      onNotify('Impossible d’enregistrer la copie stylisée.', 'error');
    } finally {
      setSavingCopy(false);
    }
  };

  const scaleBadge =
    stylize.effect === 'popart'
      ? stylize.scale < 34
        ? 'Néon'
        : stylize.scale < 67
          ? 'Feu'
          : 'Pastel'
      : stylize.effect === 'motion'
        ? `${Math.round((stylize.scale / 100 - 0.5) * 180)}°`
        : `${stylize.scale} %`;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Darkroom Stage */}
      <div className="lg:col-span-8 space-y-3 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center p-1 rounded-xl bg-[var(--sk-surface-muted)]">
            <button
              type="button"
              onClick={() => setShowUnstylized(false)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                !showUnstylized
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs font-semibold'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Stylisée</span>
            </button>
            <button
              type="button"
              onClick={() => setShowUnstylized(true)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                showUnstylized
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs font-semibold'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Sans effet</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCopyLook}
              title="Copier ce style pour l’appliquer à d’autres photos"
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5 text-[#4F5D95]" />
              <span className="hidden sm:inline">Copier le style</span>
            </button>
            <button
              type="button"
              onClick={() => {
                updateStylize({ ...DEFAULT_STYLIZE });
                setShowUnstylized(false);
                onNotify('Effet de stylisation retiré.', 'info');
              }}
              className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Réinitialiser</span>
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--sk-border)] bg-[#141518] p-5 md:p-7 flex flex-col items-center justify-center min-h-[450px] gap-3">
          <canvas
            ref={previewCanvasRef}
            className="max-w-full max-h-[60vh] w-auto h-auto rounded-md shadow-2xl"
          />
          <p className="text-[11px] text-white/65">
            {showUnstylized ? (
              <span>Aperçu avant stylisation</span>
            ) : (
              <>
                Effet actif :{' '}
                <span className="text-white font-semibold">{activeDef.label}</span>
                {stylize.effect !== 'none' && (
                  <span className="text-white/50">
                    {' '}
                    · Combinable avec vos cadres, compositions et fusions
                  </span>
                )}
              </>
            )}
          </p>
        </div>
      </div>

      {/* Right: Stylize Studio Inspector */}
      <aside className="lg:col-span-4 rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#4F5D95]" />
            <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
              Styliser ({STYLIZE_EFFECTS.length - 1} effets)
            </h2>
          </div>
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap gap-1">
          {(
            [
              { id: 'all', label: 'Tout' },
              { id: 'draw', label: 'Dessin & BD' },
              { id: 'retro', label: 'Rétro & Pixels' },
              { id: 'distort', label: 'Déformations' },
              { id: 'blur', label: 'Flous créatifs' },
            ] as const
          ).map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setFamily(cat.id)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                family === cat.id
                  ? 'bg-[#4F5D95] text-white'
                  : 'bg-[var(--sk-surface-muted)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>

        {/* 18 Artistic Effects Grid */}
        <div className="grid grid-cols-2 gap-1.5 max-h-[290px] overflow-y-auto pr-0.5">
          {visibleEffects.map((item) => {
            const active = stylize.effect === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={item.desc}
                onClick={() => {
                  setShowUnstylized(false);
                  updateStylize({
                    effect: item.id,
                    intensity: item.defaultIntensity ?? DEFAULT_STYLIZE.intensity,
                    scale: item.defaultScale ?? DEFAULT_STYLIZE.scale,
                    mix: item.id === 'none' ? 100 : stylize.mix || 100,
                  });
                }}
                className={`text-left p-2 rounded-xl border transition-colors cursor-pointer flex items-center gap-2 ${
                  active
                    ? 'border-[#4F5D95] bg-[#4F5D95]/14 text-[#4F5D95] dark:text-[#A4B3F0]'
                    : 'border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className="w-6 h-6 rounded-lg border border-black/15 shrink-0"
                  style={{
                    background: `linear-gradient(135deg, ${item.swatch[0]} 50%, ${item.swatch[1]} 50%)`,
                  }}
                />
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-[var(--sk-ink)] truncate">
                    {item.label}
                  </p>
                  <p className="text-[10px] text-[var(--sk-muted)] line-clamp-1">
                    {item.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        {/* Sliders when an effect is active */}
        {stylize.effect !== 'none' && (
          <div className="space-y-3 pt-3 border-t border-[var(--sk-border)]">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--sk-ink)] font-medium">
                  {activeDef.intensityLabel}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    updateStylize({ intensity: activeDef.defaultIntensity ?? 65 })
                  }
                  className="font-mono text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] tabular-nums cursor-pointer"
                >
                  {stylize.intensity} %
                </button>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={stylize.intensity}
                onChange={(e) => updateStylize({ intensity: Number(e.target.value) })}
                className="w-full accent-[#4F5D95] cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--sk-ink)] font-medium">
                  {activeDef.scaleLabel}
                </span>
                <button
                  type="button"
                  onClick={() => updateStylize({ scale: activeDef.defaultScale ?? 50 })}
                  className="font-mono text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] tabular-nums cursor-pointer"
                >
                  {scaleBadge}
                </button>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={stylize.scale}
                onChange={(e) => updateStylize({ scale: Number(e.target.value) })}
                className="w-full accent-[#4F5D95] cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--sk-ink)] font-medium">
                  Mélange avec la photo
                </span>
                <button
                  type="button"
                  onClick={() => updateStylize({ mix: 100 })}
                  className="font-mono text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] tabular-nums cursor-pointer"
                >
                  {stylize.mix} %
                </button>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                value={stylize.mix}
                onChange={(e) => updateStylize({ mix: Number(e.target.value) })}
                className="w-full accent-[#4F5D95] cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* Save / Export */}
        <div className="space-y-2 pt-3 border-t border-[var(--sk-border)]">
          {stylize.effect !== 'none' && (
            <button
              type="button"
              onClick={() => void handleSaveCopy()}
              disabled={savingCopy}
              className="w-full py-2 rounded-xl bg-[#4F5D95]/14 hover:bg-[#4F5D95]/22 text-[#4F5D95] dark:text-[#A4B3F0] text-xs font-semibold disabled:opacity-50 inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>
                {savingCopy
                  ? 'Enregistrement…'
                  : 'Enregistrer une copie dans la photothèque'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenExport}
            className="w-full py-2.5 rounded-xl bg-[#4F5D95] text-white text-xs font-semibold hover:opacity-95 transition-opacity inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exporter cette photo</span>
          </button>
        </div>
      </aside>
    </div>
  );
}
