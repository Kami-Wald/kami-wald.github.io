export type OndeCategory = 'memo' | 'podcast' | 'musique' | 'ambiance' | 'autre';

export const ONDE_CATEGORY_LABELS: Record<OndeCategory, string> = {
  memo: 'Mémo vocal',
  podcast: 'Podcast / Voix',
  musique: 'Musique',
  ambiance: 'Ambiance',
  autre: 'Autre',
};

export interface OndeMarker {
  id: string;
  time: number; // seconds in source buffer
  label: string;
}

export interface OndeRegion {
  id: string;
  start: number; // seconds in source buffer
  end: number; // seconds in source buffer
  kind: 'cut' | 'mute';
}

export type OndeSfxKind =
  | 'censor-beep'
  | 'chime'
  | 'whoosh'
  | 'applause'
  | 'tick-tock'
  | 'outro-chord'
  | 'pop-notif';

export interface OndeSfxInsert {
  id: string;
  kind: OndeSfxKind;
  start: number; // seconds in source buffer
  duration: number; // seconds
  replaceSource: boolean; // true for censor beep (mutes underlying speech!)
  volume: number; // 0.2..1.0
}

export const ONDE_SFX_META: Record<
  OndeSfxKind,
  { label: string; hint: string; defaultDur: number; replaceSource: boolean }
> = {
  'censor-beep': {
    label: 'Bip de censure',
    hint: 'Masque le mot sélectionné par un bip net 1 kHz',
    defaultDur: 0.65,
    replaceSource: true,
  },
  chime: {
    label: 'Carillon transition',
    hint: 'Tintement clair pour séparer deux chapitres',
    defaultDur: 1.1,
    replaceSource: false,
  },
  whoosh: {
    label: 'Whoosh',
    hint: 'Souffle cinématique rapide de transition',
    defaultDur: 0.85,
    replaceSource: false,
  },
  applause: {
    label: 'Applaudissements',
    hint: 'Salve synthétisée douce de fin de séquence',
    defaultDur: 2.2,
    replaceSource: false,
  },
  'tick-tock': {
    label: 'Tic-tac',
    hint: 'Pulsation horloge légère (suspense / quiz)',
    defaultDur: 2.0,
    replaceSource: false,
  },
  'outro-chord': {
    label: 'Accord final',
    hint: 'Accord chaleureux de conclusion',
    defaultDur: 1.8,
    replaceSource: false,
  },
  'pop-notif': {
    label: 'Note pop',
    hint: 'Petit son ponctuel pour souligner une idée',
    defaultDur: 0.35,
    replaceSource: false,
  },
};

export type AmbienceKind = 'none' | 'rain' | 'cafe' | 'lofi-pad' | 'wind' | 'clip';

export interface OndeBackgroundMix {
  source: AmbienceKind;
  clipId?: string; // when source === 'clip'
  volume: number; // 0..0.85
  ducking: boolean; // auto-lower background when main voice speaks
  duckingDepthDb: number; // 6..20 dB attenuation during speech
}

export const DEFAULT_BACKGROUND_MIX: OndeBackgroundMix = {
  source: 'none',
  volume: 0.28,
  ducking: true,
  duckingDepthDb: 13,
};

export type CompressorPreset = 'off' | 'gentle' | 'podcast' | 'radio';

export interface OndeEffects {
  styleId?: string;
  normalize: boolean;
  highPassHz: number; // 0 (off) or 60..600 Hz
  lowPassHz: number; // 0 (off = 20kHz) or 400..14000 Hz
  eqLowDb: number; // -12..+12 dB (120 Hz)
  eqMidDb: number; // -12..+12 dB (1.8 kHz presence)
  eqHighDb: number; // -12..+12 dB (6.5 kHz air/clarity)
  compressor: CompressorPreset;
  gainDb: number; // -12..+18 dB
  reverbMix: number; // 0..0.75
  delayMix: number; // 0..0.55
  delayTimeMs: number; // 100..480 ms
  drive: number; // 0..1 (warm saturation / overdrive)
  pitchSemitones: number; // -12..+12
  speed: number; // 0.5..2.0
  crackle: number; // 0..1 (vinyl/tape analog texture)
  ringModHz: number; // 0 (off) or 25..180 Hz (robot / cyber)
  reverse: boolean;
}

export interface OndeEditState {
  trimStart: number;
  trimEnd: number; // 0 means full duration
  fadeInSec: number;
  fadeOutSec: number;
  regions: OndeRegion[];
  markers: OndeMarker[];
  inserts?: OndeSfxInsert[];
  background?: OndeBackgroundMix;
  effects: OndeEffects;
}

export interface OndeClip {
  id: string;
  title: string;
  category: OndeCategory;
  blobId: string;
  mimeType: string;
  size: number;
  durationSec: number;
  sampleRate: number;
  channels: number;
  notes: string;
  edit: OndeEditState;
  createdAt: number;
  updatedAt: number;
}

export interface OndeAnalysisResult {
  bpm: number | null;
  bpmConfidence: 'haute' | 'moyenne' | 'faible';
  musicalKey: string;
  dominantNote: string;
  dominantHz: number | null;
}

export const DEFAULT_ONDE_EFFECTS: OndeEffects = {
  styleId: 'raw',
  normalize: false,
  highPassHz: 0,
  lowPassHz: 0,
  eqLowDb: 0,
  eqMidDb: 0,
  eqHighDb: 0,
  compressor: 'off',
  gainDb: 0,
  reverbMix: 0,
  delayMix: 0,
  delayTimeMs: 240,
  drive: 0,
  pitchSemitones: 0,
  speed: 1,
  crackle: 0,
  ringModHz: 0,
  reverse: false,
};

export function normalizeEffects(fx?: Partial<OndeEffects>): OndeEffects {
  return {
    ...DEFAULT_ONDE_EFFECTS,
    ...(fx ?? {}),
  };
}

export function createDefaultEditState(durationSec: number, markers: OndeMarker[] = []): OndeEditState {
  return {
    trimStart: 0,
    trimEnd: durationSec,
    fadeInSec: 0,
    fadeOutSec: 0,
    regions: [],
    markers,
    inserts: [],
    background: { ...DEFAULT_BACKGROUND_MIX },
    effects: { ...DEFAULT_ONDE_EFFECTS },
  };
}

export interface OndeStylePad {
  id: string;
  label: string;
  group: 'studio' | 'vintage' | 'espace' | 'voix';
  description: string;
  effects: OndeEffects;
}

export const ONDE_STYLE_PADS: OndeStylePad[] = [
  // Studio & Nettoyage
  {
    id: 'raw',
    label: 'Original brut',
    group: 'studio',
    description: 'Son source intact sans traitement',
    effects: { ...DEFAULT_ONDE_EFFECTS, styleId: 'raw' },
  },
  {
    id: 'podcast',
    label: 'Voix Podcast',
    group: 'studio',
    description: 'Présence radio, coupe-bas et compression équilibrée',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'podcast',
      normalize: true,
      highPassHz: 95,
      eqLowDb: 1.5,
      eqMidDb: 3,
      eqHighDb: 2,
      compressor: 'podcast',
    },
  },
  {
    id: 'dictaphone',
    label: 'Dictaphone clair',
    group: 'studio',
    description: 'Coupe les bruits sourds et renforce la parole',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'dictaphone',
      normalize: true,
      highPassHz: 150,
      eqLowDb: -2.5,
      eqMidDb: 4.5,
      eqHighDb: 3,
      compressor: 'gentle',
    },
  },
  {
    id: 'warm-studio',
    label: 'Chaleur studio',
    group: 'studio',
    description: 'Graves ronds, douce saturation lampe et air léger',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'warm-studio',
      normalize: true,
      highPassHz: 70,
      eqLowDb: 3,
      eqMidDb: 1,
      eqHighDb: 1.5,
      compressor: 'gentle',
      drive: 0.14,
      reverbMix: 0.14,
    },
  },

  // Vintage & Lo-Fi
  {
    id: 'radio-1940',
    label: 'Radio 1940',
    group: 'vintage',
    description: 'Bande passante rétro, grain lampe et léger crépitement',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'radio-1940',
      normalize: true,
      highPassHz: 420,
      lowPassHz: 2600,
      eqMidDb: 5,
      compressor: 'radio',
      drive: 0.42,
      crackle: 0.45,
    },
  },
  {
    id: 'telephone',
    label: 'Téléphone',
    group: 'vintage',
    description: 'Voix filtrée façon combiné filaire classique',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'telephone',
      normalize: true,
      highPassHz: 380,
      lowPassHz: 3100,
      eqMidDb: 6,
      compressor: 'radio',
      drive: 0.25,
    },
  },
  {
    id: 'vhs-lofi',
    label: 'Cassette Lo-Fi',
    group: 'vintage',
    description: 'Aigus adoucis, chaleur bande magnétique et souffle doux',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'vhs-lofi',
      normalize: true,
      highPassHz: 85,
      lowPassHz: 4200,
      eqLowDb: 2.5,
      eqHighDb: -4,
      drive: 0.28,
      crackle: 0.32,
      reverbMix: 0.12,
    },
  },
  {
    id: 'vinyl-33',
    label: 'Vinyle 33t',
    group: 'vintage',
    description: 'Rondeur analogique et poussière de sillon',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'vinyl-33',
      normalize: true,
      highPassHz: 60,
      lowPassHz: 7800,
      eqLowDb: 2,
      eqMidDb: 1,
      drive: 0.18,
      crackle: 0.55,
    },
  },

  // Espace & Ambiances
  {
    id: 'cathedral',
    label: 'Cathédrale',
    group: 'espace',
    description: 'Vaste réverbération monumentale et ample',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'cathedral',
      normalize: true,
      highPassHz: 90,
      eqHighDb: -1.5,
      reverbMix: 0.68,
      delayMix: 0.16,
      delayTimeMs: 320,
    },
  },
  {
    id: 'underwater',
    label: 'Sous l’eau',
    group: 'espace',
    description: 'Immersion profonde étouffée avec écho aquatique',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'underwater',
      normalize: true,
      lowPassHz: 520,
      eqLowDb: 4,
      reverbMix: 0.42,
      delayMix: 0.22,
      delayTimeMs: 280,
    },
  },
  {
    id: 'ethereal',
    label: 'Rêve éthéré',
    group: 'espace',
    description: 'Écho flottant, aigus soyeux et halo atmosphérique',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'ethereal',
      normalize: true,
      highPassHz: 110,
      eqHighDb: 3.5,
      reverbMix: 0.58,
      delayMix: 0.34,
      delayTimeMs: 360,
    },
  },
  {
    id: 'concert-hall',
    label: 'Salle concert',
    group: 'espace',
    description: 'Scène large, présence brillante et réflexion naturelle',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'concert-hall',
      normalize: true,
      eqLowDb: 2,
      eqHighDb: 2,
      compressor: 'gentle',
      reverbMix: 0.36,
      delayMix: 0.1,
      delayTimeMs: 140,
    },
  },

  // Voix & Effets créatifs
  {
    id: 'walkie-talkie',
    label: 'Talkie-walkie',
    group: 'voix',
    description: 'Transmission radio nerveuse et saturée',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'walkie-talkie',
      normalize: true,
      highPassHz: 520,
      lowPassHz: 2200,
      eqMidDb: 8,
      compressor: 'radio',
      drive: 0.68,
      crackle: 0.35,
    },
  },
  {
    id: 'megaphone',
    label: 'Mégaphone',
    group: 'voix',
    description: 'Projection forte et métallique en plein air',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'megaphone',
      normalize: true,
      highPassHz: 460,
      lowPassHz: 3600,
      eqMidDb: 7.5,
      drive: 0.55,
      delayMix: 0.14,
      delayTimeMs: 120,
    },
  },
  {
    id: 'deep-cinema',
    label: 'Voix Cinéma',
    group: 'voix',
    description: 'Timbre grave profond façon bande-annonce',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'deep-cinema',
      normalize: true,
      pitchSemitones: -4,
      eqLowDb: 5,
      eqHighDb: 2,
      compressor: 'podcast',
      reverbMix: 0.18,
    },
  },
  {
    id: 'robot-cyber',
    label: 'Robot / Cyber',
    group: 'voix',
    description: 'Modulation en anneau synthétique et écho court',
    effects: {
      ...DEFAULT_ONDE_EFFECTS,
      styleId: 'robot-cyber',
      normalize: true,
      highPassHz: 140,
      ringModHz: 68,
      compressor: 'radio',
      delayMix: 0.18,
      delayTimeMs: 110,
    },
  },
];

export function hasActiveProcessing(edit: OndeEditState, sourceDuration: number): boolean {
  const e = normalizeEffects(edit.effects);
  const trimChanged =
    edit.trimStart > 0.01 || (edit.trimEnd > 0 && Math.abs(edit.trimEnd - sourceDuration) > 0.02);
  const bgActive = edit.background && edit.background.source !== 'none';
  const insertsActive = (edit.inserts?.length ?? 0) > 0;
  return Boolean(
    trimChanged ||
      edit.fadeInSec > 0.01 ||
      edit.fadeOutSec > 0.01 ||
      edit.regions.length > 0 ||
      insertsActive ||
      bgActive ||
      e.normalize ||
      e.highPassHz > 0 ||
      e.lowPassHz > 0 ||
      e.eqLowDb !== 0 ||
      e.eqMidDb !== 0 ||
      e.eqHighDb !== 0 ||
      e.compressor !== 'off' ||
      e.gainDb !== 0 ||
      e.reverbMix > 0.001 ||
      e.delayMix > 0.001 ||
      e.drive > 0.001 ||
      e.pitchSemitones !== 0 ||
      Math.abs(e.speed - 1) > 0.001 ||
      e.crackle > 0.001 ||
      e.ringModHz > 0 ||
      e.reverse,
  );
}
