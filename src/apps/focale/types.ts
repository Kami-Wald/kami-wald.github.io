export type FocaleSectionId =
  | 'library'
  | 'retouch'
  | 'stylize'
  | 'frames'
  | 'compositions'
  | 'fusion'
  | 'panoramic';

export type CropRatioId =
  | 'original'
  | 'custom'
  | '1:1'
  | '4:5'
  | '4:3'
  | '3:2'
  | '2:3'
  | '16:9'
  | '9:16';

export type FrameStyleId =
  | 'none'
  | 'gallery'
  | 'polaroid'
  | 'film'
  | 'palette'
  | 'torn'
  | 'burned'
  | 'wave'
  | 'stamp'
  | 'stitch'
  | 'zigzag'
  | 'punk'
  | 'washi'
  | 'artdeco'
  | 'arch'
  | 'neon';

export type FrameToneId = 'white' | 'cream' | 'obsidian' | 'harmonic';

export type PrivacyMode = 'blur' | 'pixelate';

export type ExportFormat = 'image/jpeg' | 'image/webp' | 'image/png';

export interface PrivacyMask {
  id: string;
  /** Normalized coordinates (0..1) relative to the cropped & oriented photo */
  x: number;
  y: number;
  w: number;
  h: number;
  mode: PrivacyMode;
  strength: number; // 1..10
}

export interface PhotoAdjustments {
  exposure: number; // -50..50
  contrast: number; // -50..50
  shadows?: number; // -50..50
  highlights?: number; // -50..50
  saturation: number; // -100..100
  warmth: number; // -50..50
  clarity: number; // 0..50
  vignette: number; // 0..80
  grain: number; // 0..50
  grayscale: boolean;
  sepia: number; // 0..60
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  cropRatio: CropRatioId;
  /** Pan offset (-1..1) when cropping or zooming inside the canvas */
  cropOffsetX: number;
  cropOffsetY: number;
  /** Inner zoom (1..3) to reframe freely inside the canvas */
  cropZoom?: number;
  /** Free custom canvas width in pixels when cropRatio === 'custom' */
  cropCustomW?: number;
  /** Free custom canvas height in pixels when cropRatio === 'custom' */
  cropCustomH?: number;
}

export interface WatermarkConfig {
  enabled: boolean;
  text: string;
  position: 'br' | 'bl' | 'bc';
  opacity: number; // 0.15..0.9
  size: 'sm' | 'md' | 'lg';
}

export interface FrameConfig {
  style: FrameStyleId;
  tone: FrameToneId;
  caption: string;
  dateText: string;
  paddingScale: number; // 0.7..1.4
}

export interface ExifSummary {
  hasExif: boolean;
  hasGps: boolean;
  cameraHint?: string;
}

export type StylizeEffectId =
  | 'none'
  | 'manga'
  | 'comic'
  | 'pastel'
  | 'sketch'
  | 'child'
  | 'engraving'
  | 'pixel'
  | 'gameboy'
  | 'popart'
  | 'mosaic'
  | 'wave'
  | 'swirl'
  | 'glitch'
  | 'kaleido'
  | 'motion'
  | 'radial'
  | 'tiltshift'
  | 'dreamy';

export interface StylizeConfig {
  effect: StylizeEffectId;
  intensity: number; // 0..100
  scale: number; // 0..100 (pixel size, wave frequency, blur reach...)
  mix: number; // 20..100 (% blend with non-stylized photo)
}

export interface FocalePhoto {
  id: string;
  blobId: string;
  name: string;
  width: number;
  height: number;
  fileSize: number;
  mimeType: string;
  thumbnailDataUrl: string;
  palette: string[];
  exif: ExifSummary;
  adjustments: PhotoAdjustments;
  masks: PrivacyMask[];
  watermark: WatermarkConfig;
  frame: FrameConfig;
  stylize?: StylizeConfig;
  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_ADJUSTMENTS: PhotoAdjustments = {
  exposure: 0,
  contrast: 0,
  shadows: 0,
  highlights: 0,
  saturation: 0,
  warmth: 0,
  clarity: 0,
  vignette: 0,
  grain: 0,
  grayscale: false,
  sepia: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  cropRatio: 'original',
  cropOffsetX: 0,
  cropOffsetY: 0,
  cropZoom: 1,
  cropCustomW: 1200,
  cropCustomH: 900,
};

export const DEFAULT_WATERMARK: WatermarkConfig = {
  enabled: false,
  text: '',
  position: 'br',
  opacity: 0.55,
  size: 'md',
};

export const DEFAULT_FRAME: FrameConfig = {
  style: 'none',
  tone: 'white',
  caption: '',
  dateText: '',
  paddingScale: 1,
};

export const DEFAULT_STYLIZE: StylizeConfig = {
  effect: 'none',
  intensity: 65,
  scale: 50,
  mix: 100,
};

export type PresetCategory = 'Couleur' | 'Vintage' | 'Argentique' | 'Noir & Blanc' | 'Créatif';

export type CompositionSlotStyleId =
  | 'clean'
  | 'polaroid'
  | 'stitch'
  | 'torn'
  | 'burned'
  | 'wave'
  | 'zigzag'
  | 'washi';

export type BlendModeId =
  | 'source-over'
  | 'screen'
  | 'multiply'
  | 'overlay'
  | 'soft-light'
  | 'lighten'
  | 'darken'
  | 'difference';

export type FadeMaskId = 'none' | 'horizontal' | 'vertical' | 'radial' | 'radial-inv';

export interface PhotoPreset {
  id: string;
  label: string;
  category: PresetCategory;
  swatch: [string, string];
  patch: Partial<PhotoAdjustments>;
}

export const PHOTO_PRESETS: PhotoPreset[] = [
  {
    id: 'natural',
    label: 'Original',
    category: 'Couleur',
    swatch: ['#94A3B8', '#E2E8F0'],
    patch: {
      exposure: 0,
      contrast: 0,
      saturation: 0,
      warmth: 0,
      clarity: 0,
      vignette: 0,
      grain: 0,
      grayscale: false,
      sepia: 0,
    },
  },
  {
    id: 'golden',
    label: 'Heure dorée',
    category: 'Couleur',
    swatch: ['#D97706', '#FDE68A'],
    patch: {
      exposure: 6,
      contrast: 8,
      saturation: 14,
      warmth: 28,
      clarity: 6,
      vignette: 14,
      grain: 6,
      grayscale: false,
      sepia: 6,
    },
  },
  {
    id: 'mediterranean',
    label: 'Méditerranée',
    category: 'Couleur',
    swatch: ['#0284C7', '#F59E0B'],
    patch: {
      exposure: 8,
      contrast: 12,
      saturation: 28,
      warmth: 10,
      clarity: 14,
      vignette: 8,
      grain: 0,
      grayscale: false,
      sepia: 0,
    },
  },
  {
    id: 'atlantic',
    label: 'Atlantique',
    category: 'Couleur',
    swatch: ['#1E3A5F', '#7DD3FC'],
    patch: {
      exposure: -2,
      contrast: 14,
      saturation: -8,
      warmth: -22,
      clarity: 16,
      vignette: 18,
      grain: 8,
      grayscale: false,
      sepia: 0,
    },
  },
  {
    id: 'forest',
    label: 'Forêt profonde',
    category: 'Couleur',
    swatch: ['#14532D', '#4ADE80'],
    patch: {
      exposure: -6,
      contrast: 16,
      saturation: 8,
      warmth: -8,
      clarity: 18,
      vignette: 26,
      grain: 6,
      grayscale: false,
      sepia: 4,
    },
  },
  {
    id: 'nordic-mist',
    label: 'Brume nordique',
    category: 'Couleur',
    swatch: ['#64748B', '#CBD5E1'],
    patch: {
      exposure: 10,
      contrast: -12,
      saturation: -32,
      warmth: -14,
      clarity: 4,
      vignette: 10,
      grain: 12,
      grayscale: false,
      sepia: 0,
    },
  },
  {
    id: 'pastel-soft',
    label: 'Pastel doux',
    category: 'Couleur',
    swatch: ['#F9A8D4', '#BFDBFE'],
    patch: {
      exposure: 12,
      contrast: -10,
      saturation: -10,
      warmth: 6,
      clarity: 2,
      vignette: 6,
      grain: 4,
      grayscale: false,
      sepia: 4,
    },
  },
  {
    id: 'vintage-70s',
    label: 'Vintage 70’s',
    category: 'Vintage',
    swatch: ['#B45309', '#FCD34D'],
    patch: {
      exposure: 4,
      contrast: -6,
      saturation: -16,
      warmth: 30,
      clarity: 4,
      vignette: 26,
      grain: 20,
      grayscale: false,
      sepia: 22,
    },
  },
  {
    id: 'postcard-60s',
    label: 'Carte postale 60’s',
    category: 'Vintage',
    swatch: ['#0D9488', '#FDE68A'],
    patch: {
      exposure: 10,
      contrast: -8,
      saturation: -12,
      warmth: 18,
      clarity: 4,
      vignette: 18,
      grain: 16,
      grayscale: false,
      sepia: 16,
    },
  },
  {
    id: 'super-8',
    label: 'Super 8',
    category: 'Vintage',
    swatch: ['#7C2D12', '#FB923C'],
    patch: {
      exposure: -2,
      contrast: 18,
      saturation: -14,
      warmth: 26,
      clarity: 12,
      vignette: 38,
      grain: 34,
      grayscale: false,
      sepia: 24,
    },
  },
  {
    id: 'polaroid-78',
    label: 'Polaroid 1978',
    category: 'Vintage',
    swatch: ['#B45309', '#FEF3C7'],
    patch: {
      exposure: 8,
      contrast: -10,
      saturation: -20,
      warmth: 24,
      clarity: 0,
      vignette: 28,
      grain: 24,
      grayscale: false,
      sepia: 20,
    },
  },
  {
    id: 'retro-faded',
    label: 'Rétro délavé',
    category: 'Vintage',
    swatch: ['#A1887F', '#EFEBE9'],
    patch: {
      exposure: 14,
      contrast: -20,
      saturation: -34,
      warmth: 14,
      clarity: 0,
      vignette: 20,
      grain: 18,
      grayscale: false,
      sepia: 18,
    },
  },
  {
    id: 'vhs-90s',
    label: 'VHS 1990',
    category: 'Vintage',
    swatch: ['#4338CA', '#F472B6'],
    patch: {
      exposure: -2,
      contrast: 16,
      saturation: -8,
      warmth: -18,
      clarity: 22,
      vignette: 32,
      grain: 36,
      grayscale: false,
      sepia: 6,
    },
  },
  {
    id: 'sepia-vintage',
    label: 'Sépia 1920',
    category: 'Vintage',
    swatch: ['#78350F', '#D6B892'],
    patch: {
      exposure: 0,
      contrast: 10,
      saturation: -55,
      warmth: 18,
      clarity: 6,
      vignette: 34,
      grain: 26,
      grayscale: false,
      sepia: 52,
    },
  },
  {
    id: 'daguerreotype',
    label: 'Daguerréotype',
    category: 'Vintage',
    swatch: ['#292524', '#D6C7B2'],
    patch: {
      exposure: -4,
      contrast: 28,
      saturation: -85,
      warmth: 12,
      clarity: 20,
      vignette: 48,
      grain: 30,
      grayscale: false,
      sepia: 46,
    },
  },
  {
    id: 'argentique',
    label: 'Argentique 400',
    category: 'Argentique',
    swatch: ['#92400E', '#FDBA74'],
    patch: {
      exposure: 4,
      contrast: 10,
      saturation: -12,
      warmth: 14,
      clarity: 8,
      vignette: 22,
      grain: 22,
      grayscale: false,
      sepia: 10,
    },
  },
  {
    id: 'portra-warm',
    label: 'Portrait Doux',
    category: 'Argentique',
    swatch: ['#C2785C', '#F7D9C4'],
    patch: {
      exposure: 7,
      contrast: -4,
      saturation: -6,
      warmth: 16,
      clarity: 4,
      vignette: 10,
      grain: 14,
      grayscale: false,
      sepia: 8,
    },
  },
  {
    id: 'kodachrome-64',
    label: 'Diapo 64',
    category: 'Argentique',
    swatch: ['#B91C1C', '#F59E0B'],
    patch: {
      exposure: 2,
      contrast: 20,
      saturation: 18,
      warmth: 14,
      clarity: 16,
      vignette: 24,
      grain: 18,
      grayscale: false,
      sepia: 8,
    },
  },
  {
    id: 'soft-matte',
    label: 'Matin doux',
    category: 'Argentique',
    swatch: ['#A8A29E', '#F5F5F4'],
    patch: {
      exposure: 12,
      contrast: -14,
      saturation: -18,
      warmth: 8,
      clarity: 0,
      vignette: 8,
      grain: 10,
      grayscale: false,
      sepia: 5,
    },
  },
  {
    id: 'bw-classic',
    label: 'N&B Classique',
    category: 'Noir & Blanc',
    swatch: ['#1F2937', '#D1D5DB'],
    patch: {
      exposure: 2,
      contrast: 22,
      saturation: -100,
      warmth: 0,
      clarity: 16,
      vignette: 22,
      grain: 14,
      grayscale: true,
      sepia: 0,
    },
  },
  {
    id: 'bw-leica',
    label: 'N&B Dramatique',
    category: 'Noir & Blanc',
    swatch: ['#09090B', '#A1A1AA'],
    patch: {
      exposure: -4,
      contrast: 42,
      saturation: -100,
      warmth: 0,
      clarity: 32,
      vignette: 38,
      grain: 24,
      grayscale: true,
      sepia: 0,
    },
  },
  {
    id: 'bw-velvet',
    label: 'Charbon doux',
    category: 'Noir & Blanc',
    swatch: ['#3F3F46', '#E4E4E7'],
    patch: {
      exposure: 6,
      contrast: -6,
      saturation: -100,
      warmth: 0,
      clarity: 6,
      vignette: 26,
      grain: 18,
      grayscale: true,
      sepia: 4,
    },
  },
  {
    id: 'cine-teal',
    label: 'Cinéma',
    category: 'Créatif',
    swatch: ['#0F766E', '#F97316'],
    patch: {
      exposure: -4,
      contrast: 22,
      saturation: 10,
      warmth: -14,
      clarity: 22,
      vignette: 32,
      grain: 16,
      grayscale: false,
      sepia: 0,
    },
  },
  {
    id: 'dusk-violet',
    label: 'Crépuscule',
    category: 'Créatif',
    swatch: ['#581C87', '#F472B6'],
    patch: {
      exposure: -6,
      contrast: 18,
      saturation: 22,
      warmth: -30,
      clarity: 14,
      vignette: 30,
      grain: 12,
      grayscale: false,
      sepia: 0,
    },
  },
  {
    id: 'night-neon',
    label: 'Néon Nocturne',
    category: 'Créatif',
    swatch: ['#1D4ED8', '#EC4899'],
    patch: {
      exposure: -8,
      contrast: 34,
      saturation: 46,
      warmth: -24,
      clarity: 30,
      vignette: 34,
      grain: 14,
      grayscale: false,
      sepia: 0,
    },
  },
  {
    id: 'punk-zine',
    label: 'Fanzine Punk',
    category: 'Créatif',
    swatch: ['#18181B', '#EF4444'],
    patch: {
      exposure: -4,
      contrast: 48,
      saturation: -45,
      warmth: 8,
      clarity: 44,
      vignette: 45,
      grain: 46,
      grayscale: false,
      sepia: 0,
    },
  },
];

export const CROP_RATIO_VALUES: Record<CropRatioId, number | null> = {
  original: null,
  custom: null,
  '1:1': 1,
  '4:5': 4 / 5,
  '4:3': 4 / 3,
  '3:2': 3 / 2,
  '2:3': 2 / 3,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
};

export interface CompositionSlotRect {
  /** Normalized 0..1 inside the inner grid area */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CompositionLayoutDef {
  id: string;
  label: string;
  photoCount: 2 | 3 | 4 | 5;
  slots: CompositionSlotRect[];
}

export const COMPOSITION_LAYOUTS: CompositionLayoutDef[] = [
  // 2 PHOTOS
  {
    id: '2-cols',
    label: 'Côte à côte',
    photoCount: 2,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
  },
  {
    id: '2-rows',
    label: 'Empilées',
    photoCount: 2,
    slots: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
  },
  {
    id: '2-asym',
    label: 'Vedette + Colonne',
    photoCount: 2,
    slots: [
      { x: 0, y: 0, w: 0.65, h: 1 },
      { x: 0.65, y: 0, w: 0.35, h: 1 },
    ],
  },
  {
    id: '2-topheavy',
    label: 'Panorama + Bande',
    photoCount: 2,
    slots: [
      { x: 0, y: 0, w: 1, h: 0.66 },
      { x: 0, y: 0.66, w: 1, h: 0.34 },
    ],
  },

  // 3 PHOTOS
  {
    id: '3-left-hero',
    label: 'Grande à gauche',
    photoCount: 3,
    slots: [
      { x: 0, y: 0, w: 0.56, h: 1 },
      { x: 0.56, y: 0, w: 0.44, h: 0.5 },
      { x: 0.56, y: 0.5, w: 0.44, h: 0.5 },
    ],
  },
  {
    id: '3-top-hero',
    label: 'Grande en haut',
    photoCount: 3,
    slots: [
      { x: 0, y: 0, w: 1, h: 0.58 },
      { x: 0, y: 0.58, w: 0.5, h: 0.42 },
      { x: 0.5, y: 0.58, w: 0.5, h: 0.42 },
    ],
  },
  {
    id: '3-triptych',
    label: 'Triptyque vertical',
    photoCount: 3,
    slots: [
      { x: 0, y: 0, w: 1 / 3, h: 1 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 1 },
    ],
  },
  {
    id: '3-strips',
    label: '3 bandes cinéma',
    photoCount: 3,
    slots: [
      { x: 0, y: 0, w: 1, h: 1 / 3 },
      { x: 0, y: 1 / 3, w: 1, h: 1 / 3 },
      { x: 0, y: 2 / 3, w: 1, h: 1 / 3 },
    ],
  },

  // 4 PHOTOS
  {
    id: '4-grid',
    label: 'Grille 2 × 2',
    photoCount: 4,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    id: '4-left-hero',
    label: '1 grande + 3 côté',
    photoCount: 4,
    slots: [
      { x: 0, y: 0, w: 0.62, h: 1 },
      { x: 0.62, y: 0, w: 0.38, h: 1 / 3 },
      { x: 0.62, y: 1 / 3, w: 0.38, h: 1 / 3 },
      { x: 0.62, y: 2 / 3, w: 0.38, h: 1 / 3 },
    ],
  },
  {
    id: '4-top-hero',
    label: '1 grande + 3 bas',
    photoCount: 4,
    slots: [
      { x: 0, y: 0, w: 1, h: 0.6 },
      { x: 0, y: 0.6, w: 1 / 3, h: 0.4 },
      { x: 1 / 3, y: 0.6, w: 1 / 3, h: 0.4 },
      { x: 2 / 3, y: 0.6, w: 1 / 3, h: 0.4 },
    ],
  },
  {
    id: '4-mosaic',
    label: 'Mosaïque éditoriale',
    photoCount: 4,
    slots: [
      { x: 0, y: 0, w: 0.62, h: 0.56 },
      { x: 0.62, y: 0, w: 0.38, h: 0.56 },
      { x: 0, y: 0.56, w: 0.38, h: 0.44 },
      { x: 0.38, y: 0.56, w: 0.62, h: 0.44 },
    ],
  },

  // 5 PHOTOS
  {
    id: '5-left-hero',
    label: '1 grande + 4 grille',
    photoCount: 5,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.25, h: 0.5 },
      { x: 0.75, y: 0, w: 0.25, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.25, h: 0.5 },
      { x: 0.75, y: 0.5, w: 0.25, h: 0.5 },
    ],
  },
  {
    id: '5-2-over-3',
    label: '2 haut + 3 bas',
    photoCount: 5,
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.54 },
      { x: 0.5, y: 0, w: 0.5, h: 0.54 },
      { x: 0, y: 0.54, w: 1 / 3, h: 0.46 },
      { x: 1 / 3, y: 0.54, w: 1 / 3, h: 0.46 },
      { x: 2 / 3, y: 0.54, w: 1 / 3, h: 0.46 },
    ],
  },
  {
    id: '5-3-over-2',
    label: '3 haut + 2 bas',
    photoCount: 5,
    slots: [
      { x: 0, y: 0, w: 1 / 3, h: 0.44 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 0.44 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 0.44 },
      { x: 0, y: 0.44, w: 0.5, h: 0.56 },
      { x: 0.5, y: 0.44, w: 0.5, h: 0.56 },
    ],
  },
  {
    id: '5-center-focus',
    label: 'Centre vedette',
    photoCount: 5,
    slots: [
      { x: 0, y: 0, w: 0.26, h: 0.5 },
      { x: 0, y: 0.5, w: 0.26, h: 0.5 },
      { x: 0.26, y: 0, w: 0.48, h: 1 },
      { x: 0.74, y: 0, w: 0.26, h: 0.5 },
      { x: 0.74, y: 0.5, w: 0.26, h: 0.5 },
    ],
  },
  {
    id: '5-magazine',
    label: 'Planche magazine',
    photoCount: 5,
    slots: [
      { x: 0, y: 0, w: 0.6, h: 0.62 },
      { x: 0.6, y: 0, w: 0.4, h: 0.31 },
      { x: 0.6, y: 0.31, w: 0.4, h: 0.31 },
      { x: 0, y: 0.62, w: 0.45, h: 0.38 },
      { x: 0.45, y: 0.62, w: 0.55, h: 0.38 },
    ],
  },
];
