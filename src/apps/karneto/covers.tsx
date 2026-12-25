import { useRef, useState } from 'react';
import {
  BookOpen,
  Briefcase,
  Calendar,
  Camera,
  Check,
  Compass,
  Feather,
  FileText,
  Flame,
  Folder,
  Globe,
  Heart,
  Home,
  Image as ImageIcon,
  Layers,
  Leaf,
  Lightbulb,
  Link2,
  MapPin,
  Music,
  Palette,
  Search,
  Sparkles,
  Star,
  Target,
  Upload,
  X,
} from 'lucide-react';
import coverForestImg from '../../assets/images/karneto_cover_forest_1798156143924.jpg';
import coverDeskImg from '../../assets/images/karneto_cover_desk_1798156144338.jpg';
import coverCoastImg from '../../assets/images/karneto_cover_coast_1798156144775.jpg';
import coverBotanicalImg from '../../assets/images/karneto_cover_botanical_1798156145443.jpg';
import coverTerracottaImg from '../../assets/images/karneto_cover_terracotta_1798156145788.jpg';
import coverLibraryImg from '../../assets/images/karneto_cover_library_1798156146107.jpg';
import type {
  CoverPaletteId,
  CoverPatternId,
  KarnetoPage,
  PageCoverConfig,
  PageIcon,
} from './types';

/* -------------------------------------------------------------------------- */
/*  16 RICH COLORS & SOFT GRADIENTS                                           */
/* -------------------------------------------------------------------------- */

export interface CoverColorOption {
  id: string;
  label: string;
  background: string;
}

export const COVER_COLORS: CoverColorOption[] = [
  { id: 'pine', label: 'Sapin', background: 'linear-gradient(120deg, #155c51 0%, #1f7d6e 55%, #2f9987 100%)' },
  { id: 'sage', label: 'Sauge douce', background: 'linear-gradient(120deg, #7c9a89 0%, #9ab5a3 55%, #bed2c4 100%)' },
  { id: 'linen', label: 'Lin chaud', background: 'linear-gradient(120deg, #d7cbb8 0%, #e7dece 55%, #f2ece0 100%)' },
  { id: 'sand', label: 'Sable doré', background: 'linear-gradient(120deg, #a68259 0%, #c09e73 55%, #d6bb96 100%)' },
  { id: 'terracotta', label: 'Terre cuite', background: 'linear-gradient(120deg, #a74933 0%, #c76046 55%, #dc8369 100%)' },
  { id: 'apricot', label: 'Abricot papier', background: 'linear-gradient(120deg, #e09f7d 0%, #ecc0a3 55%, #f6dbc6 100%)' },
  { id: 'ochre', label: 'Ocre soleil', background: 'linear-gradient(120deg, #b8842a 0%, #d4a348 55%, #e8c373 100%)' },
  { id: 'moss', label: 'Mousse forêt', background: 'linear-gradient(120deg, #4b6043 0%, #657c58 55%, #849c74 100%)' },
  { id: 'ocean', label: 'Mer d’Iroise', background: 'linear-gradient(120deg, #21576c 0%, #2f758e 55%, #4f98b0 100%)' },
  { id: 'sky', label: 'Brume matinale', background: 'linear-gradient(120deg, #8aa7be 0%, #aec6d8 55%, #d2e2ed 100%)' },
  { id: 'indigo', label: 'Indigo encre', background: 'linear-gradient(120deg, #323f6e 0%, #4a5b94 55%, #6b7db8 100%)' },
  { id: 'lavender', label: 'Lavande douce', background: 'linear-gradient(120deg, #8a7ea6 0%, #aba0c4 55%, #ccc4df 100%)' },
  { id: 'plum', label: 'Prune velours', background: 'linear-gradient(120deg, #643652 0%, #834b6d 55%, #a86c90 100%)' },
  { id: 'rose', label: 'Argile rosée', background: 'linear-gradient(120deg, #be7b7b 0%, #d59c9c 55%, #e8c1c1 100%)' },
  { id: 'slate', label: 'Ardoise', background: 'linear-gradient(120deg, #334155 0%, #4b5d73 55%, #6a7d94 100%)' },
  { id: 'charcoal', label: 'Encre nuit', background: 'linear-gradient(120deg, #1d2429 0%, #2d3840 55%, #42515c 100%)' },
];

/* -------------------------------------------------------------------------- */
/*  10 CUSTOMIZABLE VECTOR PATTERNS × 12 COLOR PALETTES (= 120 VARIANTS)      */
/* -------------------------------------------------------------------------- */

export interface CoverPalette {
  id: CoverPaletteId;
  label: string;
  bg: string;
  stroke: string;
  accent: string;
}

export const COVER_PALETTES: CoverPalette[] = [
  { id: 'sage', label: 'Sauge', bg: '#C6D4C9', stroke: '#4A6E5C', accent: '#176B5E' },
  { id: 'pine', label: 'Sapin', bg: '#164A42', stroke: '#68B6A6', accent: '#C6EFE6' },
  { id: 'sand', label: 'Sable', bg: '#EFE7D9', stroke: '#A68863', accent: '#7D6040' },
  { id: 'terracotta', label: 'Terre cuite', bg: '#EED6CB', stroke: '#B8523A', accent: '#8E3824' },
  { id: 'ochre', label: 'Ocre', bg: '#F4E6C5', stroke: '#B8842A', accent: '#8C5F14' },
  { id: 'slate', label: 'Ardoise', bg: '#DCE3EB', stroke: '#4E6278', accent: '#2C3D50' },
  { id: 'indigo', label: 'Indigo', bg: '#2C375E', stroke: '#8CA0DF', accent: '#D4DDF8' },
  { id: 'plum', label: 'Prune', bg: '#EADBE4', stroke: '#7E4568', accent: '#562945' },
  { id: 'rose', label: 'Argile', bg: '#F3E0E0', stroke: '#B46A6A', accent: '#864343' },
  { id: 'ocean', label: 'Océan', bg: '#D4E6EC', stroke: '#286C82', accent: '#184A5C' },
  { id: 'moss', label: 'Mousse', bg: '#DDE4D5', stroke: '#556D49', accent: '#35492B' },
  { id: 'charcoal', label: 'Nuit', bg: '#22282C', stroke: '#7B8C96', accent: '#C5D1D8' },
];

export const COVER_PATTERNS: Array<{ id: CoverPatternId; label: string }> = [
  { id: 'topo', label: 'Topographie' },
  { id: 'botanical', label: 'Feuillage' },
  { id: 'artdeco', label: 'Éventails' },
  { id: 'waves', label: 'Vagues' },
  { id: 'grid', label: 'Grille' },
  { id: 'dots', label: 'Pois' },
  { id: 'chevron', label: 'Chevrons' },
  { id: 'linen', label: 'Trame lin' },
  { id: 'diamonds', label: 'Losanges' },
  { id: 'stripes', label: 'Rayures' },
];

function buildPatternSvgDataUri(patternId: CoverPatternId, palette: CoverPalette): string {
  const { stroke, accent } = palette;
  let svg = '';
  switch (patternId) {
    case 'topo':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120" fill="none">
        <path d="M-20 30 C40 5, 90 55, 140 28 C190 0, 220 45, 260 22" stroke="${stroke}" stroke-opacity="0.34" stroke-width="1.4"/>
        <path d="M-20 52 C35 28, 95 76, 150 48 C195 22, 225 68, 260 44" stroke="${stroke}" stroke-opacity="0.28" stroke-width="1.3"/>
        <path d="M-20 76 C45 50, 100 98, 155 70 C200 48, 230 92, 260 68" stroke="${accent}" stroke-opacity="0.26" stroke-width="1.2"/>
        <path d="M-20 100 C50 75, 105 116, 165 94 C205 78, 235 112, 260 92" stroke="${stroke}" stroke-opacity="0.24" stroke-width="1.1"/>
        <ellipse cx="62" cy="40" rx="22" ry="11" stroke="${stroke}" stroke-opacity="0.24" stroke-width="1.1"/>
        <ellipse cx="188" cy="78" rx="26" ry="12" stroke="${accent}" stroke-opacity="0.22" stroke-width="1.1"/>
      </svg>`;
      break;
    case 'botanical':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120" fill="none">
        <path d="M18 102 C38 72, 62 48, 98 18" stroke="${stroke}" stroke-opacity="0.34" stroke-width="1.3"/>
        <path d="M40 78 C24 72, 22 56, 38 56 C44 64, 44 72, 40 78 Z" fill="${stroke}" fill-opacity="0.16" stroke="${stroke}" stroke-opacity="0.35" stroke-width="1"/>
        <path d="M58 58 C56 40, 72 34, 78 46 C72 54, 64 58, 58 58 Z" fill="${accent}" fill-opacity="0.14" stroke="${accent}" stroke-opacity="0.32" stroke-width="1"/>
        <path d="M74 42 C88 42, 98 52, 90 62 C80 60, 74 52, 74 42 Z" fill="${stroke}" fill-opacity="0.15" stroke="${stroke}" stroke-opacity="0.32" stroke-width="1"/>
        <circle cx="94" cy="24" r="3" fill="${accent}" fill-opacity="0.32"/>
      </svg>`;
      break;
    case 'artdeco':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80" fill="none">
        <path d="M0 40 A40 40 0 0 1 80 40" stroke="${stroke}" stroke-opacity="0.32" stroke-width="1.2"/>
        <path d="M12 40 A28 28 0 0 1 68 40" stroke="${accent}" stroke-opacity="0.25" stroke-width="1.1"/>
        <path d="M24 40 A16 16 0 0 1 56 40" stroke="${stroke}" stroke-opacity="0.25" stroke-width="1.1"/>
        <path d="M-40 80 A40 40 0 0 1 40 80" stroke="${stroke}" stroke-opacity="0.32" stroke-width="1.2"/>
        <path d="M40 80 A40 40 0 0 1 120 80" stroke="${stroke}" stroke-opacity="0.32" stroke-width="1.2"/>
        <path d="M40 40 L40 12 M40 40 L22 18 M40 40 L58 18" stroke="${accent}" stroke-opacity="0.2" stroke-width="1"/>
      </svg>`;
      break;
    case 'waves':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="48" viewBox="0 0 96 48" fill="none">
        <path d="M0 16 Q24 2, 48 16 T96 16" stroke="${stroke}" stroke-opacity="0.36" stroke-width="1.5"/>
        <path d="M0 32 Q24 18, 48 32 T96 32" stroke="${accent}" stroke-opacity="0.28" stroke-width="1.4"/>
        <path d="M0 48 Q24 34, 48 48 T96 48" stroke="${stroke}" stroke-opacity="0.2" stroke-width="1.2"/>
      </svg>`;
      break;
    case 'grid':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32" fill="none">
        <path d="M32 0 H0 V32" stroke="${stroke}" stroke-opacity="0.28" stroke-width="1"/>
        <circle cx="0" cy="0" r="1.5" fill="${accent}" fill-opacity="0.4"/>
      </svg>`;
      break;
    case 'dots':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28" fill="none">
        <circle cx="7" cy="7" r="2.2" fill="${stroke}" fill-opacity="0.34"/>
        <circle cx="21" cy="21" r="1.6" fill="${accent}" fill-opacity="0.32"/>
      </svg>`;
      break;
    case 'chevron':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="36" viewBox="0 0 44 36" fill="none">
        <path d="M0 18 L22 4 L44 18" stroke="${stroke}" stroke-opacity="0.35" stroke-width="1.5"/>
        <path d="M0 34 L22 20 L44 34" stroke="${accent}" stroke-opacity="0.26" stroke-width="1.4"/>
      </svg>`;
      break;
    case 'linen':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path d="M0 6 H24 M0 18 H24" stroke="${stroke}" stroke-opacity="0.18" stroke-width="1"/>
        <path d="M6 0 V24 M18 0 V24" stroke="${accent}" stroke-opacity="0.16" stroke-width="1"/>
        <path d="M0 12 H10 M14 24 V14" stroke="${stroke}" stroke-opacity="0.24" stroke-width="1"/>
      </svg>`;
      break;
    case 'diamonds':
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="44" viewBox="0 0 44 44" fill="none">
        <path d="M22 2 L42 22 L22 42 L2 22 Z" stroke="${stroke}" stroke-opacity="0.3" stroke-width="1.2"/>
        <path d="M22 12 L32 22 L22 32 L12 22 Z" fill="${accent}" fill-opacity="0.12" stroke="${accent}" stroke-opacity="0.25" stroke-width="1"/>
      </svg>`;
      break;
    case 'stripes':
    default:
      svg = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none">
        <path d="M-6 24 L24 -6 M6 30 L30 6" stroke="${stroke}" stroke-opacity="0.28" stroke-width="1.6"/>
        <path d="M0 24 L24 0" stroke="${accent}" stroke-opacity="0.16" stroke-width="1"/>
      </svg>`;
      break;
  }
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

/* -------------------------------------------------------------------------- */
/*  12 OFFLINE GALLERY COVERS (6 HD PHOTOS + 6 ARTISTIC VECTOR SCENES)        */
/* -------------------------------------------------------------------------- */

export interface CoverGalleryItem {
  id: string;
  label: string;
  category: 'Photos' | 'Illustrations';
  imageSrc?: string;
  svgScene?: string;
}

function makeSceneUri(svg: string): string {
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

export const COVER_GALLERY: CoverGalleryItem[] = [
  { id: 'photo-forest', label: 'Forêt matinale', category: 'Photos', imageSrc: coverForestImg },
  { id: 'photo-desk', label: 'Bureau & carnet', category: 'Photos', imageSrc: coverDeskImg },
  { id: 'photo-coast', label: 'Côte bretonne', category: 'Photos', imageSrc: coverCoastImg },
  { id: 'photo-botanical', label: 'Herbier aquarelle', category: 'Photos', imageSrc: coverBotanicalImg },
  { id: 'photo-terracotta', label: 'Arches ocre', category: 'Photos', imageSrc: coverTerracottaImg },
  { id: 'photo-library', label: 'Bibliothèque bois', category: 'Photos', imageSrc: coverLibraryImg },
  {
    id: 'art-dunes',
    label: 'Dunes dorées',
    category: 'Illustrations',
    svgScene: makeSceneUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#F6E6CF"/><stop offset="100%" stop-color="#E7C29B"/></linearGradient></defs>
      <rect width="800" height="260" fill="url(#sky)"/>
      <circle cx="620" cy="72" r="34" fill="#FFF7E6" fill-opacity="0.88"/>
      <path d="M0 175 Q180 110 380 165 T800 145 L800 260 L0 260 Z" fill="#D59F6E"/>
      <path d="M0 205 Q220 140 460 198 T800 185 L800 260 L0 260 Z" fill="#BD7F50"/>
      <path d="M0 232 Q260 185 520 228 T800 218 L800 260 L0 260 Z" fill="#9D5F37"/>
    </svg>`),
  },
  {
    id: 'art-peaks',
    label: 'Crêtes alpines',
    category: 'Illustrations',
    svgScene: makeSceneUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice">
      <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#DAE7E5"/><stop offset="100%" stop-color="#B9D0CC"/></linearGradient></defs>
      <rect width="800" height="260" fill="url(#g)"/>
      <circle cx="190" cy="72" r="28" fill="#FAF5EB" fill-opacity="0.85"/>
      <path d="M0 210 L130 118 L245 178 L390 88 L540 182 L675 104 L800 175 L800 260 L0 260 Z" fill="#5D877E"/>
      <path d="M0 228 L175 148 L310 202 L475 126 L640 208 L800 154 L800 260 L0 260 Z" fill="#2A6157"/>
      <path d="M0 245 L220 188 L420 235 L620 186 L800 230 L800 260 L0 260 Z" fill="#17453D"/>
    </svg>`),
  },
  {
    id: 'art-aurora',
    label: 'Aurore boréale',
    category: 'Illustrations',
    svgScene: makeSceneUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice">
      <rect width="800" height="260" fill="#182530"/>
      <path d="M-20 140 Q180 35 380 120 T820 75 L820 170 Q580 190 360 155 T-20 185 Z" fill="#258F7B" fill-opacity="0.45"/>
      <path d="M-20 110 Q220 65 440 135 T820 105 L820 165 Q540 145 320 175 T-20 150 Z" fill="#6CD4BC" fill-opacity="0.28"/>
      <circle cx="120" cy="44" r="2" fill="#FFF" fill-opacity="0.8"/>
      <circle cx="310" cy="30" r="1.5" fill="#FFF" fill-opacity="0.7"/>
      <circle cx="520" cy="52" r="2.2" fill="#FFF" fill-opacity="0.75"/>
      <circle cx="710" cy="38" r="1.8" fill="#FFF" fill-opacity="0.8"/>
      <path d="M0 218 Q220 190 460 215 T800 202 L800 260 L0 260 Z" fill="#0F1820"/>
    </svg>`),
  },
  {
    id: 'art-bauhaus',
    label: 'Atelier géométrique',
    category: 'Illustrations',
    svgScene: makeSceneUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice">
      <rect width="800" height="260" fill="#F2ECE1"/>
      <circle cx="150" cy="130" r="95" fill="#176B5E" fill-opacity="0.85"/>
      <rect x="245" y="45" width="170" height="170" rx="18" fill="#D59F6E" fill-opacity="0.85"/>
      <path d="M450 215 A110 110 0 0 1 670 215 Z" fill="#C2593F" fill-opacity="0.82"/>
      <circle cx="660" cy="92" r="46" fill="#3B4D76" fill-opacity="0.82"/>
      <line x1="60" y1="225" x2="740" y2="225" stroke="#1E2926" stroke-opacity="0.22" stroke-width="2"/>
    </svg>`),
  },
  {
    id: 'art-seigaiha',
    label: 'Vagues japonaises',
    category: 'Illustrations',
    svgScene: makeSceneUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice">
      <defs>
        <pattern id="seigaiha" width="80" height="40" patternUnits="userSpaceOnUse">
          <circle cx="40" cy="40" r="38" fill="#23485E" stroke="#DDE8EE" stroke-opacity="0.45" stroke-width="1.6"/>
          <circle cx="40" cy="40" r="28" fill="none" stroke="#DDE8EE" stroke-opacity="0.35" stroke-width="1.4"/>
          <circle cx="40" cy="40" r="18" fill="none" stroke="#DDE8EE" stroke-opacity="0.3" stroke-width="1.2"/>
          <circle cx="0" cy="20" r="38" fill="#1D3E52" stroke="#DDE8EE" stroke-opacity="0.45" stroke-width="1.6"/>
          <circle cx="0" cy="20" r="28" fill="none" stroke="#DDE8EE" stroke-opacity="0.35" stroke-width="1.4"/>
          <circle cx="80" cy="20" r="38" fill="#1D3E52" stroke="#DDE8EE" stroke-opacity="0.45" stroke-width="1.6"/>
          <circle cx="80" cy="20" r="28" fill="none" stroke="#DDE8EE" stroke-opacity="0.35" stroke-width="1.4"/>
        </pattern>
      </defs>
      <rect width="800" height="260" fill="url(#seigaiha)"/>
    </svg>`),
  },
  {
    id: 'art-watercolor',
    label: 'Lavis aquarelle',
    category: 'Illustrations',
    svgScene: makeSceneUri(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice">
      <rect width="800" height="260" fill="#F8F4EC"/>
      <ellipse cx="180" cy="120" rx="220" ry="120" fill="#A6CCB9" fill-opacity="0.52"/>
      <ellipse cx="470" cy="150" rx="240" ry="130" fill="#E6C3A5" fill-opacity="0.52"/>
      <ellipse cx="670" cy="95" rx="210" ry="115" fill="#B5C5DA" fill-opacity="0.5"/>
      <ellipse cx="340" cy="70" rx="180" ry="90" fill="#DFB2A6" fill-opacity="0.36"/>
    </svg>`),
  },
];

/* -------------------------------------------------------------------------- */
/*  RESOLVE LEGACY + NEW COVERS                                               */
/* -------------------------------------------------------------------------- */

export function resolvePageCover(page: Pick<KarnetoPage, 'cover' | 'coverTone' | 'coverUrl'>): PageCoverConfig {
  if (page.cover) return page.cover;
  if (page.coverUrl) return { kind: 'custom', url: page.coverUrl, positionY: 50, offlineCached: true };
  if (page.coverTone && page.coverTone !== 'none') {
    return { kind: 'color', id: page.coverTone };
  }
  return { kind: 'none' };
}

export function CoverBanner({
  cover,
  className = '',
  children,
}: {
  cover: PageCoverConfig;
  className?: string;
  children?: React.ReactNode;
}) {
  if (cover.kind === 'none') return null;

  if (cover.kind === 'color') {
    const color = COVER_COLORS.find((c) => c.id === cover.id) ?? COVER_COLORS[0];
    return (
      <div className={`relative overflow-hidden ${className}`} style={{ background: color.background }}>
        {children}
      </div>
    );
  }

  if (cover.kind === 'pattern') {
    const palette = COVER_PALETTES.find((p) => p.id === cover.paletteId) ?? COVER_PALETTES[0];
    const patternBg = buildPatternSvgDataUri(cover.patternId, palette);
    return (
      <div
        className={`relative overflow-hidden ${className}`}
        style={{
          backgroundColor: palette.bg,
          backgroundImage: patternBg,
          backgroundRepeat: 'repeat',
        }}
      >
        {children}
      </div>
    );
  }

  if (cover.kind === 'gallery') {
    const item = COVER_GALLERY.find((g) => g.id === cover.galleryId) ?? COVER_GALLERY[0];
    const src = item.imageSrc ?? item.svgScene ?? '';
    return (
      <div className={`relative overflow-hidden bg-[#E9E4D9] dark:bg-[var(--sk-surface-muted)] ${className}`}>
        <img
          src={src}
          alt={item.label}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
        {children}
      </div>
    );
  }

  // Custom URL or cached DataURL
  return (
    <div className={`relative overflow-hidden bg-[#E9E4D9] dark:bg-[var(--sk-surface-muted)] ${className}`}>
      <img
        src={cover.url}
        alt="Couverture de page"
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
        style={{ objectPosition: `50% ${cover.positionY ?? 50}%` }}
      />
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  IMAGE HELPERS (LOCAL UPLOAD + FETCH-TO-OFFLINE CACHE)                     */
/* -------------------------------------------------------------------------- */

export function compressImageFile(file: File, maxDim = 1400): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

/** Try to cache a remote URL locally as a compressed DataURL for offline viewing */
export async function cacheRemoteImageOffline(url: string): Promise<{ url: string; cached: boolean }> {
  try {
    const res = await fetch(url, { mode: 'cors' });
    if (!res.ok) throw new Error('HTTP error');
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) throw new Error('Not image');
    const file = new File([blob], 'cover.jpg', { type: blob.type });
    const dataUrl = await compressImageFile(file, 1400);
    return { url: dataUrl, cached: true };
  } catch {
    return { url, cached: false };
  }
}

/* -------------------------------------------------------------------------- */
/*  COVER PICKER POPOVER (GALLERY + PATTERNS + COLORS + UPLOAD/LINK)          */
/* -------------------------------------------------------------------------- */

interface CoverPickerProps {
  current: PageCoverConfig;
  onChange: (next: PageCoverConfig) => void;
  onClose: () => void;
  onNotify: (msg: string) => void;
}

export function CoverPicker({ current, onChange, onClose, onNotify }: CoverPickerProps) {
  const [tab, setTab] = useState<'gallery' | 'patterns' | 'colors' | 'upload'>(
    current.kind === 'pattern'
      ? 'patterns'
      : current.kind === 'color'
        ? 'colors'
        : current.kind === 'custom'
          ? 'upload'
          : 'gallery',
  );
  const [selectedPalette, setSelectedPalette] = useState<CoverPaletteId>(
    current.kind === 'pattern' ? current.paletteId : 'sage',
  );
  const [selectedPattern, setSelectedPattern] = useState<CoverPatternId>(
    current.kind === 'pattern' ? current.patternId : 'topo',
  );
  const [urlInput, setUrlInput] = useState(
    current.kind === 'custom' && !current.url.startsWith('data:') ? current.url : '',
  );
  const [cachingUrl, setCachingUrl] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFile(file, 1400);
      onChange({ kind: 'custom', url: dataUrl, positionY: 50, offlineCached: true });
      onNotify('Image de couverture enregistrée localement (hors ligne).');
    } catch {
      onNotify('Impossible de charger cette image.');
    }
    e.target.value = '';
  };

  const handleApplyUrl = async () => {
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      onNotify('Indique une adresse commençant par https://');
      return;
    }
    setCachingUrl(true);
    const result = await cacheRemoteImageOffline(trimmed);
    setCachingUrl(false);
    onChange({
      kind: 'custom',
      url: result.url,
      positionY: 50,
      offlineCached: result.cached,
    });
    if (result.cached) {
      onNotify('Photo téléchargée et mise en cache localement : elle restera visible hors ligne !');
    } else {
      onNotify(
        'Lien ajouté (ce site bloque la mise en cache auto : pour du 100 % hors ligne, copie l’image puis fais Ctrl+V ou importe le fichier).',
      );
    }
  };

  return (
    <div className="rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border-strong)] bg-white dark:bg-[var(--sk-surface)] shadow-xl p-4 space-y-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center rounded-xl bg-[#F4F1EA] dark:bg-[var(--sk-bg)] p-0.5 text-xs">
          {(
            [
              { id: 'gallery', label: 'Galerie (12)' },
              { id: 'patterns', label: 'Motifs' },
              { id: 'colors', label: 'Couleurs (16)' },
              { id: 'upload', label: 'Photo / Lien' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-2.5 py-1.5 rounded-lg transition-colors cursor-pointer ${
                tab === t.id
                  ? 'bg-white dark:bg-[var(--sk-surface)] text-[#176B5E] dark:text-[#6fd4c3] font-medium shadow-xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {current.kind !== 'none' && (
            <button
              type="button"
              onClick={() => onChange({ kind: 'none' })}
              className="text-xs text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
            >
              Retirer
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le sélecteur de couverture"
            className="p-1 rounded-lg text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {tab === 'gallery' && (
        <div className="space-y-3">
          {(['Photos', 'Illustrations'] as const).map((cat) => (
            <div key={cat}>
              <p className="text-[11px] font-medium text-[var(--sk-muted)] mb-1.5">{cat}</p>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {COVER_GALLERY.filter((g) => g.category === cat).map((item) => {
                  const active = current.kind === 'gallery' && current.galleryId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onChange({ kind: 'gallery', galleryId: item.id })}
                      className={`group relative h-14 rounded-xl overflow-hidden border transition-all cursor-pointer ${
                        active
                          ? 'border-[#176B5E] ring-2 ring-[#176B5E]/35'
                          : 'border-[var(--sk-border)] hover:border-[#176B5E]/60'
                      }`}
                      title={item.label}
                    >
                      <img
                        src={item.imageSrc ?? item.svgScene}
                        alt={item.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/65 to-transparent px-1.5 py-0.5 text-[10px] text-white truncate text-left">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'patterns' && (
        <div className="space-y-3">
          <div>
            <p className="text-[11px] font-medium text-[var(--sk-muted)] mb-1.5">
              1. Choisir une palette de couleurs
            </p>
            <div className="flex flex-wrap items-center gap-1.5">
              {COVER_PALETTES.map((pal) => {
                const active = selectedPalette === pal.id;
                return (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => {
                      setSelectedPalette(pal.id);
                      onChange({ kind: 'pattern', patternId: selectedPattern, paletteId: pal.id });
                    }}
                    className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] transition-all cursor-pointer ${
                      active
                        ? 'border-[#176B5E] bg-[#176B5E]/10 text-[#115248] dark:text-[#6fd4c3] font-medium'
                        : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] hover:border-[var(--sk-border-strong)]'
                    }`}
                  >
                    <span
                      className="w-3.5 h-3.5 rounded-full border border-black/10 shrink-0"
                      style={{ backgroundColor: pal.bg, boxShadow: `inset 0 0 0 3px ${pal.stroke}` }}
                    />
                    <span>{pal.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="text-[11px] font-medium text-[var(--sk-muted)] mb-1.5">
              2. Choisir un motif
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {COVER_PATTERNS.map((pat) => {
                const active =
                  current.kind === 'pattern' &&
                  current.patternId === pat.id &&
                  current.paletteId === selectedPalette;
                const previewCover: PageCoverConfig = {
                  kind: 'pattern',
                  patternId: pat.id,
                  paletteId: selectedPalette,
                };
                return (
                  <button
                    key={pat.id}
                    type="button"
                    onClick={() => {
                      setSelectedPattern(pat.id);
                      onChange(previewCover);
                    }}
                    className={`relative h-14 rounded-xl overflow-hidden border transition-all cursor-pointer text-left ${
                      active
                        ? 'border-[#176B5E] ring-2 ring-[#176B5E]/35'
                        : 'border-[var(--sk-border)] hover:border-[#176B5E]/60'
                    }`}
                  >
                    <CoverBanner cover={previewCover} className="w-full h-full">
                      <span className="absolute bottom-1 left-1.5 px-1.5 py-0.5 rounded bg-black/45 text-white text-[10px] font-medium">
                        {pat.label}
                      </span>
                    </CoverBanner>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'colors' && (
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {COVER_COLORS.map((col) => {
            const active = current.kind === 'color' && current.id === col.id;
            return (
              <button
                key={col.id}
                type="button"
                onClick={() => onChange({ kind: 'color', id: col.id })}
                title={col.label}
                className={`relative h-11 rounded-xl border transition-all cursor-pointer flex items-end p-1.5 ${
                  active
                    ? 'border-[#176B5E] ring-2 ring-[#176B5E]/40'
                    : 'border-black/10 hover:scale-[1.03]'
                }`}
                style={{ background: col.background }}
              >
                {active && (
                  <span className="w-4 h-4 rounded-full bg-white/90 text-[#176B5E] flex items-center justify-center ml-auto">
                    <Check className="w-3 h-3" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {tab === 'upload' && (
        <div className="space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handleFileChange}
            className="hidden"
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B5E] hover:bg-[#13594e] text-white text-xs font-medium cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Importer une photo locale</span>
            </button>
            <span className="text-[11px] text-[var(--sk-muted)]">
              Stockée localement dans Skouar (100 % hors ligne)
            </span>
          </div>

          <div className="pt-2 border-t border-[var(--sk-border)] space-y-1.5">
            <label className="text-[11px] font-medium text-[var(--sk-muted)] flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />
              <span>Ou coller le lien d’une photo (ex. Pexels, Unsplash…)</span>
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && void handleApplyUrl()}
                placeholder="https://images.pexels.com/photos/…"
                className="flex-1 px-3 py-1.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/60 text-xs text-[var(--sk-ink)] focus:outline-none focus:border-[#176B5E]"
              />
              <button
                type="button"
                disabled={cachingUrl || !urlInput.trim()}
                onClick={() => void handleApplyUrl()}
                className="px-3 py-1.5 rounded-xl border border-[#176B5E] text-[#176B5E] hover:bg-[#176B5E]/10 disabled:opacity-50 text-xs font-medium cursor-pointer shrink-0"
              >
                {cachingUrl ? 'Mise en cache…' : 'Appliquer'}
              </button>
            </div>
            <p className="text-[11px] text-[var(--sk-muted)]">
              Karneto essaie automatiquement de sauvegarder l’image en local pour qu’elle reste
              visible sans Internet.
            </p>
          </div>

          {current.kind === 'custom' && (
            <div className="pt-2 border-t border-[var(--sk-border)] flex items-center gap-3">
              <span className="text-[11px] text-[var(--sk-muted)] shrink-0">Cadrage vertical</span>
              <input
                type="range"
                min={0}
                max={100}
                value={current.positionY ?? 50}
                onChange={(e) =>
                  onChange({ ...current, positionY: Number(e.target.value) })
                }
                className="flex-1 accent-[#176B5E]"
              />
              <span className="text-[11px] tabular-nums text-[var(--sk-muted)] w-8 text-right">
                {current.positionY ?? 50}%
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*  PAGE ICON ENGINE (EMOJIS + SOBRES LUCIDE ICONS)                           */
/* -------------------------------------------------------------------------- */

export const EMOJI_CATEGORIES: Array<{ label: string; items: string[] }> = [
  {
    label: 'Essentiels & Travail',
    items: ['📝', '📓', '📚', '📌', '🎯', '✅', '⚡', '💡', '🧭', '🗂️', '📅', '📊', '🔧', '🛠️', '🎨', '✨'],
  },
  {
    label: 'Nature & Voyages',
    items: ['🌿', '🌲', '🍃', '🌸', '☀️', '🌊', '🏔️', '🌙', '🍂', '🌻', '🏡', '✈️', '🚆', '🗺️', '⛺', '🚲'],
  },
  {
    label: 'Quotidien & Objets',
    items: ['☕', '🍵', '🥐', '🍳', '🎧', '📷', '🎬', '🎵', '💎', '🔑', '🎁', '💌', '🕯️', '🪴', '📦', '🧩'],
  },
  {
    label: 'Visages & Humeurs',
    items: ['😊', '🙂', '😄', '🤩', '🤔', '😌', '🥳', '💪', '🙌', '👏', '❤️', '🔥', '⭐', '🎉', '🚀', '💬'],
  },
];

export const LUCIDE_ICON_MAP = {
  FileText,
  BookOpen,
  Feather,
  Compass,
  Target,
  Briefcase,
  Folder,
  Layers,
  Calendar,
  Lightbulb,
  Sparkles,
  Leaf,
  Palette,
  Camera,
  Music,
  Globe,
  MapPin,
  Home,
  Heart,
  Star,
  Flame,
  ImageIcon,
} as const;

export type LucideIconKey = keyof typeof LUCIDE_ICON_MAP;

export const ICON_COLOR_SWATCHES = [
  { id: '#176B5E', label: 'Sapin' },
  { id: '#C2593F', label: 'Terre cuite' },
  { id: '#C88A2E', label: 'Ocre' },
  { id: '#3B5998', label: 'Indigo' },
  { id: '#7D3C5C', label: 'Prune' },
  { id: '#2B879E', label: 'Océan' },
  { id: '#5E8A45', label: 'Mousse' },
  { id: '#475569', label: 'Ardoise' },
];

export function PageIconDisplay({
  icon,
  size = 'md',
}: {
  icon?: PageIcon | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
}) {
  if (!icon) return null;

  if (icon.kind === 'emoji') {
    const cls =
      size === 'lg'
        ? 'text-3xl leading-none'
        : size === 'md'
          ? 'text-xl leading-none'
          : size === 'sm'
            ? 'text-sm leading-none'
            : 'text-xs leading-none';
    return (
      <span className={`select-none ${cls}`} aria-hidden="true">
        {icon.value}
      </span>
    );
  }

  const IconComp =
    LUCIDE_ICON_MAP[icon.value as LucideIconKey] ?? LUCIDE_ICON_MAP.FileText;
  const dim =
    size === 'lg'
      ? 'w-7 h-7'
      : size === 'md'
        ? 'w-5 h-5'
        : size === 'sm'
          ? 'w-4 h-4'
          : 'w-3.5 h-3.5';
  return <IconComp className={dim} style={{ color: icon.color || '#176B5E' }} />;
}

export function PageIconPicker({
  current,
  onSelect,
  onClose,
}: {
  current?: PageIcon | null;
  onSelect: (icon: PageIcon | null) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'emoji' | 'lucide'>(current?.kind === 'lucide' ? 'lucide' : 'emoji');
  const [search, setSearch] = useState('');
  const [lucideColor, setLucideColor] = useState(
    current?.kind === 'lucide' ? current.color : '#176B5E',
  );

  const iconKeys = Object.keys(LUCIDE_ICON_MAP) as LucideIconKey[];

  return (
    <div className="w-80 max-w-[92vw] rounded-2xl border border-[#E2DDD2] dark:border-[var(--sk-border-strong)] bg-white dark:bg-[var(--sk-surface)] shadow-xl p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#F4F1EA] dark:bg-[var(--sk-bg)] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setTab('emoji')}
            className={`px-2.5 py-1 rounded-lg cursor-pointer ${
              tab === 'emoji'
                ? 'bg-white dark:bg-[var(--sk-surface)] text-[#176B5E] dark:text-[#6fd4c3] font-medium shadow-xs'
                : 'text-[var(--sk-muted)]'
            }`}
          >
            Émoticônes
          </button>
          <button
            type="button"
            onClick={() => setTab('lucide')}
            className={`px-2.5 py-1 rounded-lg cursor-pointer ${
              tab === 'lucide'
                ? 'bg-white dark:bg-[var(--sk-surface)] text-[#176B5E] dark:text-[#6fd4c3] font-medium shadow-xs'
                : 'text-[var(--sk-muted)]'
            }`}
          >
            Icônes sobres
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {current && (
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                onClose();
              }}
              className="text-[11px] text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
            >
              Retirer
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {tab === 'emoji' ? (
        <div className="space-y-2.5 max-h-64 overflow-y-auto pr-0.5">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer une catégorie…"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 text-xs focus:outline-none focus:border-[#176B5E]"
            />
          </div>
          {EMOJI_CATEGORIES.filter(
            (cat) =>
              !search.trim() ||
              cat.label.toLowerCase().includes(search.trim().toLowerCase()),
          ).map((cat) => (
            <div key={cat.label}>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--sk-muted)] mb-1">
                {cat.label}
              </p>
              <div className="grid grid-cols-8 gap-1">
                {cat.items.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => {
                      onSelect({ kind: 'emoji', value: emoji });
                      onClose();
                    }}
                    className="h-8 w-8 rounded-lg hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] flex items-center justify-center text-lg cursor-pointer transition-transform hover:scale-110"
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex items-center gap-1.5">
            {ICON_COLOR_SWATCHES.map((sw) => (
              <button
                key={sw.id}
                type="button"
                title={sw.label}
                onClick={() => setLucideColor(sw.id)}
                className={`w-5 h-5 rounded-full cursor-pointer transition-transform ${
                  lucideColor === sw.id ? 'ring-2 ring-offset-2 ring-[#176B5E] scale-110' : ''
                }`}
                style={{ backgroundColor: sw.id }}
              />
            ))}
          </div>

          <div className="grid grid-cols-6 gap-1.5">
            {iconKeys.map((key) => {
              const Comp = LUCIDE_ICON_MAP[key];
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    onSelect({ kind: 'lucide', value: key, color: lucideColor });
                    onClose();
                  }}
                  className="h-9 rounded-xl border border-transparent hover:border-[var(--sk-border)] hover:bg-[#F4F1EA] dark:hover:bg-[var(--sk-surface-muted)] flex items-center justify-center cursor-pointer"
                >
                  <Comp className="w-4 h-4" style={{ color: lucideColor }} />
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
