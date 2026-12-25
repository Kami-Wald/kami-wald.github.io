export type PlumeMode = 'document' | 'novel';

export type ChapterStatus = 'idea' | 'draft' | 'review' | 'done';

export type PlumeLoreCategory = 'character' | 'place' | 'event' | 'element';

export type PlumePaginationMode = 'pages' | 'continuous';
export type PageNumberPosition = 'none' | 'bottom-center' | 'bottom-right' | 'top-right';
export type PageNumberFormat = 'simple' | 'of-total' | 'page-label';

export interface PlumePageLayout {
  fontFamily: string; // SkouarFontDef id (backward compatible with 'sans' | 'serif' | 'mono')
  fontSize: number; // 10 .. 48
  lineHeight: number; // 1.2 .. 2.2
  margins: 'narrow' | 'normal' | 'wide';
  showRuler: boolean;
  paginationMode?: PlumePaginationMode;
  pageNumbers?: PageNumberPosition;
  pageNumberFormat?: PageNumberFormat;
}

export interface PlumeSnapshot {
  id: string;
  label: string;
  html: string;
  wordCount: number;
  createdAt: number;
}

export interface PlumeDocument {
  id: string;
  title: string;
  html: string;
  templateId?: string;
  layout: PlumePageLayout;
  snapshots: PlumeSnapshot[];
  createdAt: number;
  updatedAt: number;
}

export interface PlumeChapter {
  id: string;
  title: string;
  partTitle: string;
  status: ChapterStatus;
  summary: string;
  html: string;
  snapshots: PlumeSnapshot[];
  updatedAt: number;
}

export interface PlumeLoreSheet {
  id: string;
  category: PlumeLoreCategory;
  name: string;
  role: string;
  summary: string;
  traits: string;
  fields?: Record<string, string>;
  notes: string;
  updatedAt: number;
}

export interface PlumeNovel {
  id: string;
  title: string;
  subtitle: string;
  author: string;
  synopsis: string;
  targetWords: number;
  layout: PlumePageLayout;
  chapters: PlumeChapter[];
  lore: PlumeLoreSheet[];
  createdAt: number;
  updatedAt: number;
}

export interface PlumeSessionPrefs {
  sessionWordGoal: number;
  lastMode: PlumeMode;
}

export const DEFAULT_LAYOUT: PlumePageLayout = {
  fontFamily: 'lora',
  fontSize: 16,
  lineHeight: 1.7,
  margins: 'normal',
  showRuler: true,
  paginationMode: 'pages',
  pageNumbers: 'bottom-center',
  pageNumberFormat: 'of-total',
};

export const CHAPTER_STATUS_META: Record<
  ChapterStatus,
  { label: string; dotColor: string }
> = {
  idea: { label: 'Idée', dotColor: '#94A3B8' },
  draft: { label: 'Brouillon', dotColor: '#D97706' },
  review: { label: 'À relire', dotColor: '#2563EB' },
  done: { label: 'Terminé', dotColor: '#176B5E' },
};

export const LORE_CATEGORY_LABELS: Record<PlumeLoreCategory, string> = {
  character: 'Personnages',
  place: 'Lieux',
  event: 'Événements',
  element: 'Éléments & Objets',
};

export interface LoreFieldDef {
  key: string;
  label: string;
  placeholder: string;
  multiline?: boolean;
}

export const LORE_FIELDS_BY_CATEGORY: Record<PlumeLoreCategory, LoreFieldDef[]> = {
  character: [
    {
      key: 'ageAppearance',
      label: 'Âge & Apparence',
      placeholder: 'Ex. 34 ans, regard vif, manteau gris élimé…',
    },
    {
      key: 'personality',
      label: 'Personnalité, qualités & failles',
      placeholder: 'Ex. Loyal, perfectionniste, peur de l’abandon…',
    },
    {
      key: 'motivation',
      label: 'Objectif / Motivation principale',
      placeholder: 'Ce que le personnage veut absolument obtenir ou protéger…',
    },
    {
      key: 'relations',
      label: 'Relations & Liens clés',
      placeholder: 'Alliés, famille, rivaux, tensions…',
      multiline: true,
    },
  ],
  place: [
    {
      key: 'atmosphere',
      label: 'Atmosphère & Ambiance',
      placeholder: 'Ex. Brumeux, chaleureux, oppressant, animé…',
    },
    {
      key: 'geography',
      label: 'Localisation & Accès',
      placeholder: 'Quartier, région, architecture, points d’entrée…',
    },
    {
      key: 'sensory',
      label: 'Détails sensoriels (sons, odeurs, lumières)',
      placeholder: 'Ex. Odeur de café grillé, parquet qui craque, lumière rasante…',
      multiline: true,
    },
    {
      key: 'inhabitants',
      label: 'Habitants / Fréquentation',
      placeholder: 'Qui vit, travaille ou passe par cet endroit…',
    },
  ],
  event: [
    {
      key: 'datePeriod',
      label: 'Date / Période / Repère chronologique',
      placeholder: 'Ex. 14 octobre 1998, Automne — Chapitre 4…',
    },
    {
      key: 'location',
      label: 'Lieu de l’événement',
      placeholder: 'Où se déroule cet événement…',
    },
    {
      key: 'participants',
      label: 'Personnages impliqués',
      placeholder: 'Qui agit, qui subit, qui est témoin…',
    },
    {
      key: 'causes',
      label: 'Déclencheur & Causes',
      placeholder: 'Ce qui a provoqué cet événement…',
      multiline: true,
    },
    {
      key: 'consequences',
      label: 'Conséquences sur la suite',
      placeholder: 'Ce qui change définitivement après cet événement…',
      multiline: true,
    },
  ],
  element: [
    {
      key: 'nature',
      label: 'Nature & Apparence',
      placeholder: 'Ex. Clé ancienne, organisation secrète, règle de magie…',
    },
    {
      key: 'origin',
      label: 'Origine / Propriétaire',
      placeholder: 'D’où vient cet élément et qui le détient…',
    },
    {
      key: 'rules',
      label: 'Fonctionnement / Limites',
      placeholder: 'Ce qu’il permet de faire, son coût ou ses contraintes…',
      multiline: true,
    },
    {
      key: 'symbolism',
      label: 'Portée narrative ou symbolique',
      placeholder: 'Pourquoi cet élément compte dans l’histoire…',
    },
  ],
};
