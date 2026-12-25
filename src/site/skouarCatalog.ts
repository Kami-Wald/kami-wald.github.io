import {
  Aperture,
  ArrowLeftRight,
  AudioLines,
  BookOpen,
  Calculator,
  ChefHat,
  Compass,
  Feather,
  FileText,
  Gamepad2,
  HeartPulse,
  type LucideIcon,
  PawPrint,
  Star,
  StickyNote,
  Table2,
} from 'lucide-react';

export type SkouarDomain = 'ecrire' | 'organiser' | 'utilitaires' | 'creer' | 'quotidien';

export const SKOUAR_DOMAIN_LABELS: Record<SkouarDomain, string> = {
  ecrire: 'Écrire',
  organiser: 'Organiser',
  utilitaires: 'Utilitaires',
  creer: 'Créer',
  quotidien: 'Quotidien',
};

export interface SkouarToolSummary {
  id: string;
  name: string;
  tagline: string;
  lightweightAlternativeTo: string;
  domain: SkouarDomain;
  accent: string;
  icon: LucideIcon;
}

export const SKOUAR_TOOLS_CATALOG: SkouarToolSummary[] = [
  {
    id: 'plume',
    name: 'Plume',
    tagline: 'Écrire vos documents courants et structurer un roman.',
    lightweightAlternativeTo: 'Word, Google Docs, Scrivener',
    domain: 'ecrire',
    accent: '#C88A2E',
    icon: Feather,
  },
  {
    id: 'karneto',
    name: 'Karneto',
    tagline: 'Organiser vos notes, modèles, pages imbriquées et bases locales.',
    lightweightAlternativeTo: 'Craft, Notion, Obsidian',
    domain: 'ecrire',
    accent: '#176B5E',
    icon: BookOpen,
  },
  {
    id: 'balise',
    name: 'Balise',
    tagline: 'Notes rapides, journal du jour, mur de Post-it et mémos vocaux locaux.',
    lightweightAlternativeTo: 'Apple Notes, Google Keep',
    domain: 'ecrire',
    accent: '#4A6B7C',
    icon: StickyNote,
  },
  {
    id: 'marge',
    name: 'Marge',
    tagline: 'Lire, annoter, signer et organiser vos PDF.',
    lightweightAlternativeTo: 'Adobe Acrobat, Aperçu PDF',
    domain: 'organiser',
    accent: '#C2593F',
    icon: FileText,
  },
  {
    id: 'cockpit',
    name: 'Cockpit',
    tagline: 'Planifier votre journée, vos routines et vos sessions focus.',
    lightweightAlternativeTo: 'Todoist, TickTick, Forest',
    domain: 'organiser',
    accent: '#B94A3E',
    icon: Compass,
  },
  {
    id: 'grille',
    name: 'Grille',
    tagline: 'Tableaux fluides, formules FR/EN, graphiques, modèles et nettoyage CSV.',
    lightweightAlternativeTo: 'Excel, Google Sheets',
    domain: 'organiser',
    accent: '#7D3C5C',
    icon: Table2,
  },
  {
    id: 'fichorama',
    name: 'Fichorama',
    tagline: 'Classer et noter vos lieux, livres, films, jeux, restos et découvertes.',
    lightweightAlternativeTo: 'Letterboxd, Goodreads, Mapstr',
    domain: 'organiser',
    accent: '#2D6A8E',
    icon: Star,
  },
  {
    id: 'presse',
    name: 'Presse',
    tagline: 'Convertir, compresser par lots, agrandir et nettoyer vos fichiers hors ligne.',
    lightweightAlternativeTo: 'CloudConvert, HandBrake',
    domain: 'utilitaires',
    accent: '#2B7A57',
    icon: ArrowLeftRight,
  },
  {
    id: 'unvez',
    name: 'Unvez',
    tagline: 'Calculer, brouillon malin, convertir des unités et outils du quotidien.',
    lightweightAlternativeTo: 'Soulver, Calculatrice scientifique',
    domain: 'utilitaires',
    accent: '#6E7A38',
    icon: Calculator,
  },
  {
    id: 'focale',
    name: 'Focale',
    tagline: 'Retoucher, styliser en effets artistiques, encadrer et composer vos photos.',
    lightweightAlternativeTo: 'Lightroom, Snapseed, Photopea',
    domain: 'creer',
    accent: '#4F5D95',
    icon: Aperture,
  },
  {
    id: 'onde',
    name: 'Onde',
    tagline: 'Enregistrer, monter sur forme d’onde, Console FX et export vidéo 1440p.',
    lightweightAlternativeTo: 'Audacity, Dictaphone, Headliner',
    domain: 'creer',
    accent: '#2B879E',
    icon: AudioLines,
  },
  {
    id: 'racine',
    name: 'Racine',
    tagline: 'Carnet de santé personnel local : journal, traitements, constantes, bilans et carte ICE.',
    lightweightAlternativeTo: 'Apple Santé, Bearable, Carnet médical',
    domain: 'quotidien',
    accent: '#4F7E68',
    icon: HeartPulse,
  },
  {
    id: 'suricate',
    name: 'Suricate',
    tagline: 'Suivre vos animaux, leurs soins, fiches de garde et kits secours PDF.',
    lightweightAlternativeTo: 'Carnet vétérinaire, 11Pets',
    domain: 'quotidien',
    accent: '#6C5494',
    icon: PawPrint,
  },
  {
    id: 'mijote',
    name: 'Mijote',
    tagline: 'Recettes illustrées, vide-frigo, mode pas-à-pas avec minuteurs, courses et semainier.',
    lightweightAlternativeTo: 'Marmiton, Jow, Yazio',
    domain: 'quotidien',
    accent: '#5E8A45',
    icon: ChefHat,
  },
  {
    id: 'recre',
    name: 'Récré',
    tagline: 'Mini-jeux classiques hors ligne sans pub : Solitaire, Échecs, Mahjong, Sudoku, 2048 et plus.',
    lightweightAlternativeTo: 'Solitaire, Chess.com, Sudoku, Mahjong',
    domain: 'quotidien',
    accent: '#C96A2B',
    icon: Gamepad2,
  },
];
