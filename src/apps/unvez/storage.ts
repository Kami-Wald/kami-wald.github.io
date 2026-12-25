import { deleteRecord, getRecordsByApp, putRecord } from '../../core/storage';
import type {
  CalcHistoryItem,
  UnvezMemo,
  UnvezMemoFolder,
  UnvezPrefs,
  UnvezScratchpadDoc,
} from './types';

const APP_ID = 'calibre' as const;

export const DEFAULT_UNVEZ_PREFS: UnvezPrefs = {
  calcMode: 'simple',
  angleUnit: 'deg',
  memoryValue: 0,
  lastCategory: 'length',
  lastFromUnit: 'cm',
  lastToUnit: 'm',
  lastValue: '150',
  lastIngredient: 'flour',
};

export function makeUnvezId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createStarterFolders(): UnvezMemoFolder[] {
  const now = Date.now();
  return [
    { id: 'folder-general', name: 'Général', createdAt: now - 3000 },
    { id: 'folder-cuisine', name: 'Cuisine & Recettes', createdAt: now - 2000 },
    { id: 'folder-maison', name: 'Maison & Budget', createdAt: now - 1000 },
  ];
}

export function createStarterScratchpads(): UnvezScratchpadDoc[] {
  const now = Date.now();
  return [
    {
      id: 'scratch-budget',
      title: 'Budget mensuel (exemple)',
      content: `# Dépenses fixes
Loyer = 780
Électricité = 65
Internet = 32
Courses = 340

# Calculs automatiques
Total_fixes = Loyer + Électricité + Internet + Courses
Épargne_15 = Total_fixes * 15%

# Reste à vivre
Revenu = 2150
Reste = Revenu - Total_fixes`,
      updatedAt: now,
    },
    {
      id: 'scratch-travaux',
      title: 'Peinture salon',
      content: `# Surface des murs (en m²)
Mur_nord = 4.2 * 2.5
Mur_sud = 4.2 * 2.5
Murs_cotes = (3.6 * 2.5) * 2
Surface_totale = Mur_nord + Mur_sud + Murs_cotes

# Deux couches + 10% de marge
Surface_a_peindre = (Surface_totale * 2) + 10%
Pots_necessaires = ceil(Surface_a_peindre / 25)
Cout_estime = Pots_necessaires * 49.90`,
      updatedAt: now - 1000,
    },
  ];
}

export interface UnvezWorkspaceData {
  prefs: UnvezPrefs;
  history: CalcHistoryItem[];
  folders: UnvezMemoFolder[];
  memos: UnvezMemo[];
  scratchpads: UnvezScratchpadDoc[];
}

export async function loadUnvezWorkspace(): Promise<UnvezWorkspaceData> {
  const records = await getRecordsByApp(APP_ID);

  let prefs: UnvezPrefs = { ...DEFAULT_UNVEZ_PREFS };
  let history: CalcHistoryItem[] = [];
  const folders: UnvezMemoFolder[] = [];
  const memos: UnvezMemo[] = [];
  const scratchpads: UnvezScratchpadDoc[] = [];

  for (const rec of records) {
    if (rec.collection === 'prefs' && rec.id === 'main') {
      prefs = { ...DEFAULT_UNVEZ_PREFS, ...(rec.data as Partial<UnvezPrefs>) };
    } else if (rec.collection === 'history' && rec.id === 'tape') {
      const items = (rec.data as { items?: CalcHistoryItem[] }).items;
      if (Array.isArray(items)) history = items;
    } else if (rec.collection === 'folders') {
      folders.push(rec.data as UnvezMemoFolder);
    } else if (rec.collection === 'memos') {
      memos.push(rec.data as UnvezMemo);
    } else if (rec.collection === 'scratchpads') {
      scratchpads.push(rec.data as UnvezScratchpadDoc);
    }
  }

  if (folders.length === 0) {
    const starter = createStarterFolders();
    for (const f of starter) {
      await putRecord(APP_ID, 'folders', f.id, f);
      folders.push(f);
    }
  }

  if (scratchpads.length === 0) {
    const starter = createStarterScratchpads();
    for (const s of starter) {
      await putRecord(APP_ID, 'scratchpads', s.id, s);
      scratchpads.push(s);
    }
  }

  folders.sort((a, b) => a.createdAt - b.createdAt);
  memos.sort((a, b) => b.updatedAt - a.updatedAt);
  scratchpads.sort((a, b) => b.updatedAt - a.updatedAt);

  return { prefs, history, folders, memos, scratchpads };
}

export async function saveUnvezPrefs(prefs: UnvezPrefs): Promise<void> {
  await putRecord(APP_ID, 'prefs', 'main', prefs);
}

export async function saveCalcHistory(items: CalcHistoryItem[]): Promise<void> {
  await putRecord(APP_ID, 'history', 'tape', { items: items.slice(0, 60) });
}

export async function saveUnvezFolder(folder: UnvezMemoFolder): Promise<void> {
  await putRecord(APP_ID, 'folders', folder.id, folder);
}

export async function deleteUnvezFolder(folderId: string): Promise<void> {
  await deleteRecord(APP_ID, 'folders', folderId);
}

export async function saveUnvezMemo(memo: UnvezMemo): Promise<void> {
  await putRecord(APP_ID, 'memos', memo.id, memo);
}

export async function deleteUnvezMemo(memoId: string): Promise<void> {
  await deleteRecord(APP_ID, 'memos', memoId);
}

export async function saveUnvezScratchpad(doc: UnvezScratchpadDoc): Promise<void> {
  await putRecord(APP_ID, 'scratchpads', doc.id, doc);
}

export async function deleteUnvezScratchpad(docId: string): Promise<void> {
  await deleteRecord(APP_ID, 'scratchpads', docId);
}
