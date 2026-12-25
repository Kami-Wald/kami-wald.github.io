export type BlockType =
  | 'paragraph'
  | 'h1'
  | 'h2'
  | 'h3'
  | 'bullet'
  | 'numbered'
  | 'todo'
  | 'quote'
  | 'callout'
  | 'toggle'
  | 'code'
  | 'divider'
  | 'image'
  | 'columns'
  | 'table'
  | 'bookmark'
  | 'proscons'
  | 'button'
  | 'automation';

export type CalloutTone = 'pine' | 'amber' | 'slate' | 'terracotta';

export interface ColumnCell {
  id: string;
  title: string;
  content: string;
}

export interface TableBlockData {
  headers: string[];
  rows: string[][];
}

export interface BookmarkBlockData {
  url: string;
  title: string;
  description?: string;
  thumbnailUrl?: string;
}

export interface ProsConsBlockData {
  prosTitle: string;
  consTitle: string;
  pros: string[];
  cons: string[];
}

export type ButtonBlockAction = 'page' | 'database' | 'url';

export interface ButtonBlockData {
  label: string;
  emoji?: string;
  style: 'solid' | 'outline' | 'soft';
  actionType: ButtonBlockAction;
  targetId?: string;
  url?: string;
}

export type AutomationActionType =
  | 'insert_blocks'
  | 'create_subpage'
  | 'add_db_row'
  | 'reset_todos'
  | 'check_all_todos';

export interface AutomationPresetBlock {
  type: 'h2' | 'h3' | 'paragraph' | 'todo' | 'bullet' | 'callout' | 'divider';
  content: string;
}

export interface AutomationBlockData {
  label: string;
  emoji?: string;
  actionType: AutomationActionType;
  presetBlocks?: AutomationPresetBlock[];
  templateId?: string;
  targetDbId?: string;
  rowTitle?: string;
}

export interface Block {
  id: string;
  type: BlockType;
  content: string;
  checked?: boolean;
  open?: boolean;
  details?: string;
  calloutTone?: CalloutTone;
  imageUrl?: string;
  caption?: string;
  language?: string;
  columns?: ColumnCell[];
  table?: TableBlockData;
  bookmark?: BookmarkBlockData;
  proscons?: ProsConsBlockData;
  button?: ButtonBlockData;
  automation?: AutomationBlockData;
}

export type PageCoverTone = 'none' | 'pine' | 'slate' | 'sand' | 'terracotta' | 'indigo';

export type CoverPatternId =
  | 'topo'
  | 'grid'
  | 'dots'
  | 'chevron'
  | 'linen'
  | 'botanical'
  | 'artdeco'
  | 'waves'
  | 'diamonds'
  | 'stripes';

export type CoverPaletteId =
  | 'sage'
  | 'pine'
  | 'sand'
  | 'terracotta'
  | 'ochre'
  | 'slate'
  | 'indigo'
  | 'plum'
  | 'rose'
  | 'ocean'
  | 'moss'
  | 'charcoal';

export type PageCoverConfig =
  | { kind: 'none' }
  | { kind: 'color'; id: string }
  | { kind: 'pattern'; patternId: CoverPatternId; paletteId: CoverPaletteId }
  | { kind: 'gallery'; galleryId: string }
  | { kind: 'custom'; url: string; positionY?: number; offlineCached?: boolean };

export type PageIcon =
  | { kind: 'emoji'; value: string }
  | { kind: 'lucide'; value: string; color: string };

export interface KarnetoPage {
  id: string;
  parentId: string | null;
  title: string;
  subtitle?: string;
  icon?: PageIcon | null;
  cover?: PageCoverConfig;
  coverTone: PageCoverTone;
  coverUrl?: string;
  favorite?: boolean;
  tags: string[];
  blocks: Block[];
  createdAt: number;
  updatedAt: number;
  trashedAt?: number | null;
}

export interface KarnetoPageTemplate {
  id: string;
  name: string;
  category: 'Organisation' | 'Projets' | 'Réflexion' | 'Personnel' | 'Création' | 'Mes modèles';
  description: string;
  icon: PageIcon;
  cover: PageCoverConfig;
  tags: string[];
  subtitle?: string;
  blocks: Omit<Block, 'id'>[];
  isCustom?: boolean;
}

export type DbColumnType =
  | 'text'
  | 'select'
  | 'multiselect'
  | 'number'
  | 'progress'
  | 'date'
  | 'checkbox'
  | 'rating'
  | 'url';

export type DbCalcType =
  | 'none'
  | 'count'
  | 'filled'
  | 'sum'
  | 'avg'
  | 'min'
  | 'max'
  | 'checked_pct';

export interface DbSelectOption {
  id: string;
  label: string;
  color: 'pine' | 'amber' | 'slate' | 'terracotta' | 'indigo';
}

export interface DbColumn {
  id: string;
  name: string;
  type: DbColumnType;
  options?: DbSelectOption[];
}

export type DbCellValue = string | number | boolean | string[] | null;

export interface DbRow {
  id: string;
  title: string;
  values: Record<string, DbCellValue>;
  notes?: string;
  coverTone?: PageCoverTone;
  thumbnailUrl?: string;
  linkedPageId?: string;
  createdAt: number;
  updatedAt: number;
}

export type DbViewMode = 'table' | 'kanban' | 'calendar' | 'timeline' | 'list' | 'gallery';

export interface KarnetoDatabase {
  id: string;
  name: string;
  description: string;
  defaultView: DbViewMode;
  columns: DbColumn[];
  rows: DbRow[];
  calculations?: Record<string, DbCalcType>;
  createdAt: number;
  updatedAt: number;
  trashedAt?: number | null;
}

export interface KarnetoData {
  pages: KarnetoPage[];
  databases: KarnetoDatabase[];
  activePageId: string | null;
  activeDbId: string | null;
  scratchpad?: string;
  customTemplates?: KarnetoPageTemplate[];
}

export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  paragraph: 'Paragraphe',
  h1: 'Titre 1',
  h2: 'Titre 2',
  h3: 'Titre 3',
  bullet: 'Liste à puces',
  numbered: 'Liste numérotée',
  todo: 'Liste de tâches',
  callout: 'Encadré info',
  toggle: 'Section dépliable',
  quote: 'Citation',
  code: 'Bloc de code',
  image: 'Image locale',
  divider: 'Séparateur',
  columns: 'Colonnes (2 ou 3)',
  table: 'Tableau simple',
  bookmark: 'Carte favori / lien',
  proscons: 'Bloc Pour / Contre',
  button: 'Bouton d’action',
  automation: 'Bouton d’automatisation',
};

export const COVER_TONE_CLASSES: Record<PageCoverTone, string> = {
  none: '',
  pine: 'bg-gradient-to-r from-[#176B5E] via-[#1f7d6e] to-[#2e9180]',
  slate: 'bg-gradient-to-r from-[#334155] via-[#475569] to-[#64748b]',
  sand: 'bg-gradient-to-r from-[#9a7b56] via-[#b08e64] to-[#c7a77c]',
  terracotta: 'bg-gradient-to-r from-[#a84932] via-[#c2593f] to-[#d47158]',
  indigo: 'bg-gradient-to-r from-[#3a4778] via-[#4f5d95] to-[#6675b0]',
};

export const COVER_TONE_LABELS: Record<PageCoverTone, string> = {
  none: 'Aucun bandeau',
  pine: 'Émeraude',
  slate: 'Ardoise',
  sand: 'Sable',
  terracotta: 'Terre cuite',
  indigo: 'Indigo',
};

export const SELECT_OPTION_CLASSES: Record<DbSelectOption['color'], string> = {
  pine: 'bg-[#176B5E]/14 text-[#115248] dark:text-[#6fd4c3]',
  amber: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
  slate: 'bg-slate-500/15 text-slate-700 dark:text-slate-300',
  terracotta: 'bg-[#C2593F]/15 text-[#9c412b] dark:text-[#f09b86]',
  indigo: 'bg-indigo-500/15 text-indigo-800 dark:text-indigo-300',
};
