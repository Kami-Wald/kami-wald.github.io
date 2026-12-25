export type FichoramaSectionId = 'categories' | 'wishlist' | 'collections' | 'favorites' | 'stats';

export type FichoramaFieldType = 'select' | 'multiselect' | 'text';

export interface FichoramaFieldDef {
  key: string;
  label: string;
  type: FichoramaFieldType;
  options?: string[];
  placeholder?: string;
}

export interface FichoramaCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
  hidden: boolean;
  isBuiltin?: boolean;
  fields: FichoramaFieldDef[];
  order: number;
}

export type SheetStatus = 'done' | 'in_progress' | 'wishlist';
export type RecommendVerdict = 'yes' | 'maybe' | 'no' | '';

export interface FichoramaVisitEntry {
  id: string;
  date: string; // YYYY-MM-DD
  rating: number | null; // 0..10 (0.5 step)
  note: string;
}

export interface FichoramaSheet {
  id: string;
  categoryId: string; // Single, unique category per sheet
  title: string;
  status: SheetStatus;
  rating: number | null; // 0..10 (0.5 step)
  favorite: boolean;
  recommend: RecommendVerdict;
  url: string;
  recommendedBy: string;
  photoDataUrl?: string;
  /** Values keyed by field.key: string for text/select, string[] for multiselect */
  fields: Record<string, string | string[]>;
  tags: string[];
  review: string;
  collectionIds: string[];
  history: FichoramaVisitEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface FichoramaCollection {
  id: string;
  name: string;
  description: string;
  color: string;
  createdAt: number;
}

export const STATUS_LABELS: Record<SheetStatus, string> = {
  done: 'Testé / Vu',
  in_progress: 'En cours',
  wishlist: 'À découvrir',
};

export const RECOMMEND_LABELS: Record<Exclude<RecommendVerdict, ''>, string> = {
  yes: 'Je recommande',
  maybe: 'Mitigé',
  no: 'À éviter',
};
