import type { CSSProperties } from 'react';

export type RecreGameId =
  | 'solitaire'
  | 'chess'
  | '2048'
  | 'minesweeper'
  | 'sudoku'
  | 'memory'
  | 'connect4'
  | 'mahjong'
  | 'blockblast'
  | 'nonogram';

export type RecreCategory = 'all' | 'cartes' | 'logique' | 'arcade';

export type TableThemeId = 'felt' | 'wood' | 'linen' | 'slate';

export interface TableThemeConfig {
  id: TableThemeId;
  label: string;
  swatch: string;
  boardClass: string;
  boardStyle: CSSProperties;
  boardTextClass: string;
  boardMutedClass: string;
  isDark: boolean;
}

// Lightweight inline SVG noise / weave data URIs (100% offline, < 300 bytes each)
const FELT_NOISE_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.14'/%3E%3C/svg%3E\")";

const WOOD_GRAIN_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='240' height='120'%3E%3Cfilter id='w'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.02 0.35' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='240' height='120' filter='url(%23w)' opacity='0.18'/%3E%3C/svg%3E\")";

const LINEN_WEAVE_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='24' height='24'%3E%3Cpath d='M0 6h24M0 18h24M6 0v24M18 0v24' stroke='%238C7D65' stroke-opacity='0.11' stroke-width='1'/%3E%3C/svg%3E\")";

const SLATE_STONE_SVG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='s'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.06' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23s)' opacity='0.16'/%3E%3C/svg%3E\")";

export const TABLE_THEMES: Record<TableThemeId, TableThemeConfig> = {
  felt: {
    id: 'felt',
    label: 'Feutrine verte',
    swatch: '#145339',
    boardClass:
      'border-[6px] border-[#4A2E1B] ring-1 ring-inset ring-[#D4AF37]/30 shadow-[inset_0_0_60px_rgba(0,0,0,0.5),0_14px_30px_-10px_rgba(0,0,0,0.45)]',
    boardStyle: {
      backgroundColor: '#124C34',
      backgroundImage: `${FELT_NOISE_SVG}, radial-gradient(ellipse at 50% 25%, rgba(62, 168, 118, 0.28) 0%, rgba(15, 70, 48, 0.15) 52%, rgba(5, 28, 19, 0.72) 100%)`,
    },
    boardTextClass: 'text-[#F3F8F5]',
    boardMutedClass: 'text-[#B8D7C8]',
    isDark: true,
  },
  wood: {
    id: 'wood',
    label: 'Bois de noyer',
    swatch: '#714729',
    boardClass:
      'border-[6px] border-[#331E11] ring-1 ring-inset ring-[#E6B88A]/20 shadow-[inset_0_0_55px_rgba(20,10,4,0.52),0_14px_30px_-10px_rgba(0,0,0,0.42)]',
    boardStyle: {
      backgroundColor: '#633D22',
      backgroundImage: `${WOOD_GRAIN_SVG}, repeating-linear-gradient(180deg, rgba(255,225,190,0.04) 0px, rgba(255,225,190,0.04) 56px, rgba(25,12,4,0.22) 57px, rgba(25,12,4,0.04) 59px), radial-gradient(ellipse at 50% 20%, rgba(238, 184, 128, 0.22) 0%, rgba(62, 34, 16, 0.55) 100%)`,
    },
    boardTextClass: 'text-[#FAF3EC]',
    boardMutedClass: 'text-[#DFC7B2]',
    isDark: true,
  },
  linen: {
    id: 'linen',
    label: 'Toile de lin',
    swatch: '#ECE5D7',
    boardClass:
      'border-[5px] border-[#D4C7B2] ring-1 ring-inset ring-[#8C7B63]/25 shadow-[inset_0_0_38px_rgba(110,92,66,0.16),0_10px_24px_-12px_rgba(0,0,0,0.16)]',
    boardStyle: {
      backgroundColor: '#F3ECE0',
      backgroundImage: `${LINEN_WEAVE_SVG}, ${FELT_NOISE_SVG}, radial-gradient(ellipse at 50% 20%, rgba(255,255,255,0.65) 0%, rgba(226,214,195,0.42) 100%)`,
    },
    boardTextClass: 'text-[#24201A]',
    boardMutedClass: 'text-[#6A6053]',
    isDark: false,
  },
  slate: {
    id: 'slate',
    label: 'Ardoise naturelle',
    swatch: '#232B38',
    boardClass:
      'border-[5px] border-[#11151D] ring-1 ring-inset ring-slate-400/20 shadow-[inset_0_0_60px_rgba(0,0,0,0.58),0_14px_30px_-10px_rgba(0,0,0,0.48)]',
    boardStyle: {
      backgroundColor: '#1F2632',
      backgroundImage: `${SLATE_STONE_SVG}, linear-gradient(135deg, rgba(255,255,255,0.05) 0%, transparent 45%, rgba(0,0,0,0.35) 100%)`,
    },
    boardTextClass: 'text-[#F1F5F9]',
    boardMutedClass: 'text-[#9BA9BC]',
    isDark: true,
  },
};

export interface RecreGameMeta {
  id: RecreGameId;
  name: string;
  category: Exclude<RecreCategory, 'all'>;
  categoryLabel: string;
  tagline: string;
  durationHint: string;
  accent: string;
  scoreUnit: 'points' | 'seconds' | 'wins';
  lowerIsBetter?: boolean;
}

export const RECRE_GAMES: RecreGameMeta[] = [
  {
    id: 'solitaire',
    name: 'Solitaire',
    category: 'cartes',
    categoryLabel: 'Cartes & Tuiles',
    tagline: 'Cartes illustrées avec figures royales, tirage 1 ou 3, annuler et fin auto.',
    durationHint: '5 – 10 min',
    accent: '#15803D',
    scoreUnit: 'points',
  },
  {
    id: 'chess',
    name: 'Échecs',
    category: 'logique',
    categoryLabel: 'Logique',
    tagline: 'Règles complètes (roque, en passant, promotion), pièces Staunton, ordi 3 niveaux ou 2 joueurs.',
    durationHint: '8 – 20 min',
    accent: '#475569',
    scoreUnit: 'wins',
  },
  {
    id: 'mahjong',
    name: 'Mahjong',
    category: 'cartes',
    categoryLabel: 'Cartes & Tuiles',
    tagline: 'Tuiles gravées multicolores (cercles, bambous, dragons, saisons) 100 % résolvables.',
    durationHint: '5 – 12 min',
    accent: '#B45309',
    scoreUnit: 'seconds',
    lowerIsBetter: true,
  },
  {
    id: 'blockblast',
    name: 'Block Blast',
    category: 'arcade',
    categoryLabel: 'Arcade & Blocs',
    tagline: 'Posez librement vos pièces sur la grille 8×8 et enchaînez les combos.',
    durationHint: '3 – 10 min',
    accent: '#7C3AED',
    scoreUnit: 'points',
  },
  {
    id: '2048',
    name: '2048',
    category: 'logique',
    categoryLabel: 'Logique',
    tagline: 'Fusionnez les tuiles en grille 4×4 classique ou 5×5 détente.',
    durationHint: '3 – 8 min',
    accent: '#D97706',
    scoreUnit: 'points',
  },
  {
    id: 'sudoku',
    name: 'Sudoku',
    category: 'logique',
    categoryLabel: 'Logique',
    tagline: 'Grilles générées sur 4 niveaux avec mode crayon, aide visuelle et indice.',
    durationHint: '6 – 15 min',
    accent: '#2563EB',
    scoreUnit: 'seconds',
    lowerIsBetter: true,
  },
  {
    id: 'minesweeper',
    name: 'Démineur',
    category: 'logique',
    categoryLabel: 'Logique',
    tagline: 'Premier clic toujours sûr, 3 niveaux de grille et pose de drapeaux rapide.',
    durationHint: '2 – 8 min',
    accent: '#DC2626',
    scoreUnit: 'seconds',
    lowerIsBetter: true,
  },
  {
    id: 'nonogram',
    name: 'Nonogram',
    category: 'logique',
    categoryLabel: 'Logique',
    tagline: 'Noircissez les cases d’après les chiffres pour révéler un dessin caché.',
    durationHint: '3 – 10 min',
    accent: '#0F766E',
    scoreUnit: 'wins',
  },
  {
    id: 'memory',
    name: 'Memory',
    category: 'cartes',
    categoryLabel: 'Cartes & Tuiles',
    tagline: '18 illustrations originales en couleurs à apparier en 4×4, 6×4 ou 6×6.',
    durationHint: '2 – 5 min',
    accent: '#BE185D',
    scoreUnit: 'points',
  },
  {
    id: 'connect4',
    name: 'Puissance 4',
    category: 'arcade',
    categoryLabel: 'Arcade & Blocs',
    tagline: 'Plateau sur socle avec jetons gravés et chute animée, contre l’ordi ou à 2.',
    durationHint: '2 – 5 min',
    accent: '#CA8A04',
    scoreUnit: 'wins',
  },
];

export interface RecreGameStat {
  played: number;
  won: number;
  streak: number;
  bestStreak: number;
  bestScore?: number;
  bestTimeSec?: number;
  lastPlayedAt?: number;
}

export type RecreStatsMap = Record<RecreGameId, RecreGameStat>;

export interface RecreSettings {
  theme: TableThemeId;
  soundEnabled: boolean;
}

export interface RecreGameProps {
  theme: TableThemeConfig;
  soundEnabled: boolean;
  onOutcome: (outcome: {
    won: boolean;
    score?: number;
    timeSec?: number;
  }) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}
