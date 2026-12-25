export type GrilleSectionId = 'sheet' | 'charts' | 'workbooks' | 'templates';

export type CellFormat =
  | 'auto'
  | 'text'
  | 'number'
  | 'currency'
  | 'percent'
  | 'date'
  | 'checkbox';

export type CellBg = 'none' | 'sage' | 'amber' | 'rose' | 'sky' | 'plum' | 'sand';

export interface CellData {
  raw: string;
  format?: CellFormat;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  bg?: CellBg;
  /** Render a proportional background bar inside numeric cells */
  dataBar?: boolean;
}

export interface ConditionalRule {
  id: string;
  colIndex: number;
  type: 'sign' | 'gt' | 'lt';
  threshold?: number;
}

export type ChartType = 'bar' | 'line' | 'donut';

export interface SheetChart {
  id: string;
  title: string;
  type: ChartType;
  labelCol: number;
  valueCols: number[];
}

export interface Sheet {
  id: string;
  name: string;
  rowCount: number;
  colCount: number;
  colWidths: Record<number, number>;
  frozenHeader: boolean;
  cells: Record<string, CellData>;
  charts: SheetChart[];
  conditionalRules: ConditionalRule[];
}

export interface Workbook {
  id: string;
  name: string;
  description?: string;
  sheets: Sheet[];
  activeSheetId: string;
  createdAt: number;
  updatedAt: number;
}

export interface CellCoord {
  row: number; // 0-indexed
  col: number; // 0-indexed
}

export interface CellRange {
  start: CellCoord;
  end: CellCoord;
}

export interface EvaluatedCell {
  value: string | number | boolean | null;
  error?: string;
  display: string;
  numericValue: number | null;
}

export const CELL_BG_META: Record<
  CellBg,
  { label: string; swatch: string; className: string }
> = {
  none: {
    label: 'Aucune',
    swatch: 'transparent',
    className: '',
  },
  sand: {
    label: 'Sable',
    swatch: '#F3EFE6',
    className: 'bg-[#F5F2EB] dark:bg-[#2E2A22]',
  },
  sage: {
    label: 'Sauge',
    swatch: '#DFF0E5',
    className: 'bg-[#E9F5ED] dark:bg-[#1B3124]',
  },
  amber: {
    label: 'Miel',
    swatch: '#FAF0D3',
    className: 'bg-[#FCF5DF] dark:bg-[#382F19]',
  },
  rose: {
    label: 'Corail',
    swatch: '#F9E1DF',
    className: 'bg-[#FCECEB] dark:bg-[#3B2120]',
  },
  sky: {
    label: 'Ciel',
    swatch: '#DDEBF7',
    className: 'bg-[#EAF3FB] dark:bg-[#1B2B3A]',
  },
  plum: {
    label: 'Prune',
    swatch: '#ECE2F2',
    className: 'bg-[#F3ECF8] dark:bg-[#2F2237]',
  },
};

export const CELL_BG_ORDER: CellBg[] = ['none', 'sand', 'sage', 'amber', 'rose', 'sky', 'plum'];
