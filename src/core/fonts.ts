/**
 * Shared Skouar Typography Library
 * Reusable across Plume, Esquisse, Karneto, and future creative apps.
 * Includes timeless system classics (100% instant offline) + rich curated web fonts
 * with graceful local/system fallback stacks.
 */

export type SkouarFontCategory =
  | 'systeme'
  | 'classique'
  | 'litteraire'
  | 'manuscrite'
  | 'creative'
  | 'machine';

export interface SkouarFontDef {
  id: string;
  name: string;
  category: SkouarFontCategory;
  cssFamily: string;
  /** Closest standard PDF font family for offline pdf-lib export */
  pdfFallback: 'serif' | 'sans' | 'mono';
  hint: string;
}

export const FONT_CATEGORY_LABELS: Record<SkouarFontCategory | 'all', string> = {
  all: 'Toutes',
  systeme: 'Classiques PC',
  classique: 'Modernes',
  litteraire: 'Littéraires',
  manuscrite: 'Manuscrites',
  creative: 'Créatives',
  machine: 'Machine',
};

export const SKOUAR_FONTS: SkouarFontDef[] = [
  // ── Classiques PC (déjà sur l'ordinateur, 100 % hors-ligne instantané) ──
  {
    id: 'arial',
    name: 'Arial',
    category: 'systeme',
    cssFamily: 'Arial, Helvetica, sans-serif',
    pdfFallback: 'sans',
    hint: 'Bureautique universelle',
  },
  {
    id: 'calibri',
    name: 'Calibri / Segoe',
    category: 'systeme',
    cssFamily: 'Calibri, "Segoe UI", "Helvetica Neue", Arial, sans-serif',
    pdfFallback: 'sans',
    hint: 'Standard bureau moderne',
  },
  {
    id: 'verdana',
    name: 'Verdana',
    category: 'systeme',
    cssFamily: 'Verdana, Geneva, sans-serif',
    pdfFallback: 'sans',
    hint: 'Large & très lisible',
  },
  {
    id: 'trebuchet',
    name: 'Trebuchet MS',
    category: 'systeme',
    cssFamily: '"Trebuchet MS", "Gill Sans", Helvetica, sans-serif',
    pdfFallback: 'sans',
    hint: 'Dynamique & nette',
  },
  {
    id: 'times-new-roman',
    name: 'Times New Roman',
    category: 'systeme',
    cssFamily: '"Times New Roman", Times, serif',
    pdfFallback: 'serif',
    hint: 'Académique & traditionnelle',
  },
  {
    id: 'georgia',
    name: 'Georgia',
    category: 'systeme',
    cssFamily: 'Georgia, "Times New Roman", serif',
    pdfFallback: 'serif',
    hint: 'Chaleureuse à l’écran',
  },
  {
    id: 'garamond-sys',
    name: 'Garamond',
    category: 'systeme',
    cssFamily: 'Garamond, "EB Garamond", Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Classique d’édition',
  },
  {
    id: 'palatino',
    name: 'Palatino',
    category: 'systeme',
    cssFamily: '"Palatino Linotype", "Book Antiqua", Palatino, Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Raffinée & intemporelle',
  },
  {
    id: 'courier-new',
    name: 'Courier New',
    category: 'systeme',
    cssFamily: '"Courier New", Courier, monospace',
    pdfFallback: 'mono',
    hint: 'Machine & code classique',
  },
  {
    id: 'impact',
    name: 'Impact',
    category: 'systeme',
    cssFamily: 'Impact, "Arial Black", sans-serif',
    pdfFallback: 'sans',
    hint: 'Gros titres percutants',
  },

  // ── Modernes & Épurées (Sans-serif) ──
  {
    id: 'jakarta',
    name: 'Plus Jakarta Sans',
    category: 'classique',
    cssFamily: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    pdfFallback: 'sans',
    hint: 'Moderne & épurée',
  },
  {
    id: 'inter',
    name: 'Inter',
    category: 'classique',
    cssFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    pdfFallback: 'sans',
    hint: 'Neutre & ultra lisible',
  },
  {
    id: 'poppins',
    name: 'Poppins',
    category: 'classique',
    cssFamily: '"Poppins", "Segoe UI", Arial, sans-serif',
    pdfFallback: 'sans',
    hint: 'Géométrique & lumineuse',
  },
  {
    id: 'nunito',
    name: 'Nunito',
    category: 'classique',
    cssFamily: '"Nunito", "Segoe UI", sans-serif',
    pdfFallback: 'sans',
    hint: 'Douce & arrondie',
  },
  {
    id: 'montserrat',
    name: 'Montserrat',
    category: 'classique',
    cssFamily: '"Montserrat", "Helvetica Neue", Arial, sans-serif',
    pdfFallback: 'sans',
    hint: 'Graphique & structurée',
  },
  {
    id: 'space-grotesk',
    name: 'Space Grotesk',
    category: 'classique',
    cssFamily: '"Space Grotesk", "Helvetica Neue", sans-serif',
    pdfFallback: 'sans',
    hint: 'Studio design & tech',
  },

  // ── Littéraires & Éditoriales (Serif) ──
  {
    id: 'lora',
    name: 'Lora',
    category: 'litteraire',
    cssFamily: '"Lora", Georgia, "Times New Roman", serif',
    pdfFallback: 'serif',
    hint: 'Roman fluide & équilibré',
  },
  {
    id: 'merriweather',
    name: 'Merriweather',
    category: 'litteraire',
    cssFamily: '"Merriweather", Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Confort de lecture longue',
  },
  {
    id: 'eb-garamond',
    name: 'EB Garamond',
    category: 'litteraire',
    cssFamily: '"EB Garamond", Garamond, Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Livre & édition classique',
  },
  {
    id: 'playfair',
    name: 'Playfair Display',
    category: 'litteraire',
    cssFamily: '"Playfair Display", Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Élégante & magazine',
  },
  {
    id: 'cormorant',
    name: 'Cormorant Garamond',
    category: 'litteraire',
    cssFamily: '"Cormorant Garamond", Garamond, Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Mode, luxe & poésie',
  },
  {
    id: 'fraunces',
    name: 'Fraunces',
    category: 'litteraire',
    cssFamily: '"Fraunces", Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Éditoriale chaleureuse',
  },
  {
    id: 'cinzel',
    name: 'Cinzel',
    category: 'litteraire',
    cssFamily: '"Cinzel", Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Gravée & cinématographique',
  },

  // ── Manuscrites & Calligraphie ──
  {
    id: 'caveat',
    name: 'Caveat',
    category: 'manuscrite',
    cssFamily: '"Caveat", "Segoe Script", cursive',
    pdfFallback: 'serif',
    hint: 'Note manuscrite naturelle',
  },
  {
    id: 'dancing-script',
    name: 'Dancing Script',
    category: 'manuscrite',
    cssFamily: '"Dancing Script", "Brush Script MT", cursive',
    pdfFallback: 'serif',
    hint: 'Calligraphie souple',
  },
  {
    id: 'great-vibes',
    name: 'Great Vibes',
    category: 'manuscrite',
    cssFamily: '"Great Vibes", "Brush Script MT", cursive',
    pdfFallback: 'serif',
    hint: 'Calligraphie romantique',
  },
  {
    id: 'sacramento',
    name: 'Sacramento',
    category: 'manuscrite',
    cssFamily: '"Sacramento", "Segoe Script", cursive',
    pdfFallback: 'serif',
    hint: 'Signature fine & chic',
  },
  {
    id: 'patrick-hand',
    name: 'Patrick Hand',
    category: 'manuscrite',
    cssFamily: '"Patrick Hand", "Comic Sans MS", cursive',
    pdfFallback: 'sans',
    hint: 'Carnet écrit à la main',
  },
  {
    id: 'shadows-into-light',
    name: 'Shadows Into Light',
    category: 'manuscrite',
    cssFamily: '"Shadows Into Light", cursive',
    pdfFallback: 'sans',
    hint: 'Feutre fin créatif',
  },
  {
    id: 'indie-flower',
    name: 'Indie Flower',
    category: 'manuscrite',
    cssFamily: '"Indie Flower", "Comic Sans MS", cursive',
    pdfFallback: 'sans',
    hint: 'Journal intime spontané',
  },
  {
    id: 'amatic-sc',
    name: 'Amatic SC',
    category: 'manuscrite',
    cssFamily: '"Amatic SC", cursive',
    pdfFallback: 'sans',
    hint: 'Carnet de voyage & croquis',
  },

  // ── Créatives, Affiches & Moodboard (Display) ──
  {
    id: 'bebas-neue',
    name: 'Bebas Neue',
    category: 'creative',
    cssFamily: '"Bebas Neue", Impact, sans-serif',
    pdfFallback: 'sans',
    hint: 'Affiche cinéma & titres forts',
  },
  {
    id: 'oswald',
    name: 'Oswald',
    category: 'creative',
    cssFamily: '"Oswald", Impact, "Arial Narrow", sans-serif',
    pdfFallback: 'sans',
    hint: 'Titres condensés presse',
  },
  {
    id: 'abril-fatface',
    name: 'Abril Fatface',
    category: 'creative',
    cssFamily: '"Abril Fatface", Georgia, serif',
    pdfFallback: 'serif',
    hint: 'Affiche de caractère',
  },
  {
    id: 'syne',
    name: 'Syne',
    category: 'creative',
    cssFamily: '"Syne", "Helvetica Neue", sans-serif',
    pdfFallback: 'sans',
    hint: 'Avant-garde & moodboard',
  },
  {
    id: 'poiret-one',
    name: 'Poiret One',
    category: 'creative',
    cssFamily: '"Poiret One", "Century Gothic", sans-serif',
    pdfFallback: 'sans',
    hint: 'Art déco & géométrique fine',
  },
  {
    id: 'lobster',
    name: 'Lobster',
    category: 'creative',
    cssFamily: '"Lobster", "Brush Script MT", cursive',
    pdfFallback: 'serif',
    hint: 'Vintage café & enseigne',
  },
  {
    id: 'pacifico',
    name: 'Pacifico',
    category: 'creative',
    cssFamily: '"Pacifico", "Brush Script MT", cursive',
    pdfFallback: 'serif',
    hint: 'Pinceau rétro estival',
  },
  {
    id: 'permanent-marker',
    name: 'Permanent Marker',
    category: 'creative',
    cssFamily: '"Permanent Marker", Impact, cursive',
    pdfFallback: 'sans',
    hint: 'Marqueur pinceau énergique',
  },
  {
    id: 'righteous',
    name: 'Righteous',
    category: 'creative',
    cssFamily: '"Righteous", "Arial Rounded MT Bold", sans-serif',
    pdfFallback: 'sans',
    hint: 'Rétro-futuriste & pop',
  },
  {
    id: 'fredoka',
    name: 'Fredoka',
    category: 'creative',
    cssFamily: '"Fredoka", "Nunito", sans-serif',
    pdfFallback: 'sans',
    hint: 'Ronde & ludique',
  },

  // ── Machine à écrire, Code & Pixel (Mono) ──
  {
    id: 'jetbrains-mono',
    name: 'JetBrains Mono',
    category: 'machine',
    cssFamily: '"JetBrains Mono", Consolas, "Courier New", monospace',
    pdfFallback: 'mono',
    hint: 'Précise & structurée',
  },
  {
    id: 'courier-prime',
    name: 'Courier Prime',
    category: 'machine',
    cssFamily: '"Courier Prime", "Courier New", monospace',
    pdfFallback: 'mono',
    hint: 'Scénario & cinéma',
  },
  {
    id: 'special-elite',
    name: 'Special Elite',
    category: 'machine',
    cssFamily: '"Special Elite", "Courier New", monospace',
    pdfFallback: 'mono',
    hint: 'Machine à écrire rétro',
  },
  {
    id: 'vt323',
    name: 'VT323',
    category: 'machine',
    cssFamily: '"VT323", "Courier New", monospace',
    pdfFallback: 'mono',
    hint: 'Pixel & écran rétro',
  },
];

const LEGACY_FONT_ALIASES: Record<string, string> = {
  serif: 'lora',
  sans: 'jakarta',
  mono: 'jetbrains-mono',
};

export function resolveSkouarFont(fontId?: string | null): SkouarFontDef {
  if (!fontId) return SKOUAR_FONTS.find((f) => f.id === 'lora') ?? SKOUAR_FONTS[0];
  const normalized = LEGACY_FONT_ALIASES[fontId] ?? fontId;
  return (
    SKOUAR_FONTS.find((f) => f.id === normalized) ??
    SKOUAR_FONTS.find((f) => f.name.toLowerCase() === fontId.toLowerCase()) ??
    SKOUAR_FONTS.find((f) => f.id === 'lora') ??
    SKOUAR_FONTS[0]
  );
}

export const SKOUAR_GOOGLE_FONTS_HREF =
  'https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Amatic+SC:wght@400;700&family=Bebas+Neue&family=Caveat:wght@400;600;700&family=Cinzel:wght@400;600;700&family=Cormorant+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=Courier+Prime:ital,wght@0,400;0,700;1,400&family=Dancing+Script:wght@500;700&family=EB+Garamond:ital,wght@0,400;0,600;0,700;1,400&family=Fraunces:opsz,wght@9..144,400;9..144,600;9..144,700&family=Fredoka:wght@400;600;700&family=Great+Vibes&family=Indie+Flower&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&family=Lobster&family=Lora:ital,wght@0,400;0,600;0,700;1,400&family=Merriweather:ital,wght@0,400;0,700;1,400&family=Montserrat:wght@400;600;700&family=Nunito:wght@400;600;700&family=Oswald:wght@400;600;700&family=Pacifico&family=Patrick+Hand&family=Permanent+Marker&family=Playfair+Display:ital,wght@0,500;0,700;1,500&family=Plus+Jakarta+Sans:wght@400;500;600;700&family=Poiret+One&family=Poppins:wght@400;500;600;700&family=Righteous&family=Sacramento&family=Shadows+Into+Light&family=Space+Grotesk:wght@400;500;600;700&family=Special+Elite&family=Syne:wght@500;700;800&family=VT323&display=swap';
