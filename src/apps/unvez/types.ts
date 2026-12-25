export type UnvezSectionId = 'calc' | 'scratchpad' | 'convert' | 'tools' | 'memos';

export type CalcMode = 'simple' | 'scientific';
export type AngleUnit = 'deg' | 'rad';

export type UnitCategoryId =
  | 'length'
  | 'mass'
  | 'volume'
  | 'cooking'
  | 'temperature'
  | 'area'
  | 'speed'
  | 'time'
  | 'data';

export type CookingIngredientId =
  | 'water'
  | 'flour'
  | 'sugar'
  | 'icing-sugar'
  | 'butter'
  | 'milk'
  | 'oil'
  | 'cream'
  | 'rice'
  | 'honey';

export interface CalcHistoryItem {
  id: string;
  expression: string;
  result: string;
  numericValue: number;
  timestamp: number;
}

export interface UnvezScratchpadDoc {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

export interface UnvezMemoFolder {
  id: string;
  name: string;
  createdAt: number;
}

export type UnvezMemoKind = 'calc' | 'convert' | 'scratchpad' | 'tool';

export interface UnvezMemoPayload {
  // For 'calc'
  expression?: string;
  // For 'convert'
  categoryId?: UnitCategoryId;
  fromUnitId?: string;
  toUnitId?: string;
  inputValue?: string;
  ingredientId?: CookingIngredientId;
  // For 'scratchpad'
  scratchpadContent?: string;
  // For 'tool'
  toolTab?: 'percent' | 'recipe' | 'dates' | 'trip';
}

export interface UnvezMemo {
  id: string;
  folderId: string;
  title: string;
  kind: UnvezMemoKind;
  summary: string;
  resultText: string;
  note: string;
  payload: UnvezMemoPayload;
  createdAt: number;
  updatedAt: number;
}

export interface UnvezPrefs {
  calcMode: CalcMode;
  angleUnit: AngleUnit;
  memoryValue: number;
  lastCategory: UnitCategoryId;
  lastFromUnit: string;
  lastToUnit: string;
  lastValue: string;
  lastIngredient: CookingIngredientId;
}

export const MEMO_KIND_LABELS: Record<UnvezMemoKind, string> = {
  calc: 'Calcul',
  convert: 'Conversion',
  scratchpad: 'Brouillon',
  tool: 'Outil quotidien',
};
