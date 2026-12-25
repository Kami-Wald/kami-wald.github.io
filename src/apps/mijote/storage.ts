import { getRecordsByApp, putRecord } from '../../core/storage';
import type { MijoteData, ShoppingItem, WeekPlan } from './types';

const STORE_KEY = 'mijote_state_v1';

export const EMPTY_WEEK_PLAN: WeekPlan = {
  lun: {},
  mar: {},
  mer: {},
  jeu: {},
  ven: {},
  sam: {},
  dim: {},
};

export const DEFAULT_MIJOTE_DATA: MijoteData = {
  customRecipes: [],
  favoriteIds: ['gratin-dauphinois', 'pates-citron-parmesan', 'mousse-choco-2-ing'],
  recipeNotes: {},
  shoppingList: [],
  weekPlan: { ...EMPTY_WEEK_PLAN },
  fridgeKeys: ['oeufs', 'pates', 'tomates', 'fromage', 'ail'],
};

export async function loadMijoteData(): Promise<MijoteData> {
  try {
    const records = await getRecordsByApp('mijote');
    const found = records.find((r) => r.collection === 'state' && r.id === STORE_KEY);
    const saved = found?.data as MijoteData | undefined;
    if (!saved) return { ...DEFAULT_MIJOTE_DATA, weekPlan: { ...EMPTY_WEEK_PLAN } };
    return {
      customRecipes: Array.isArray(saved.customRecipes) ? saved.customRecipes : [],
      favoriteIds: Array.isArray(saved.favoriteIds) ? saved.favoriteIds : [],
      recipeNotes: saved.recipeNotes && typeof saved.recipeNotes === 'object' ? saved.recipeNotes : {},
      shoppingList: Array.isArray(saved.shoppingList) ? saved.shoppingList : [],
      weekPlan: saved.weekPlan ? { ...EMPTY_WEEK_PLAN, ...saved.weekPlan } : { ...EMPTY_WEEK_PLAN },
      fridgeKeys: Array.isArray(saved.fridgeKeys) ? saved.fridgeKeys : [],
    };
  } catch {
    return { ...DEFAULT_MIJOTE_DATA, weekPlan: { ...EMPTY_WEEK_PLAN } };
  }
}

export async function saveMijoteData(data: MijoteData): Promise<void> {
  try {
    await putRecord('mijote', 'state', STORE_KEY, data);
  } catch {
    // Graceful local-only fallback
  }
}

export function scaleQuantity(
  baseQty: number | null,
  defaultServings: number,
  targetServings: number,
): number | null {
  if (baseQty === null || !Number.isFinite(baseQty)) return null;
  if (defaultServings <= 0) return baseQty;
  const scaled = (baseQty * targetServings) / defaultServings;
  if (scaled >= 100) return Math.round(scaled / 5) * 5;
  if (scaled >= 10) return Math.round(scaled * 2) / 2;
  return Math.round(scaled * 4) / 4;
}

export function formatQuantity(qty: number | null, unit: string): string {
  if (qty === null) return unit ? unit : '';
  const rounded = Math.round(qty * 100) / 100;
  let numStr: string;
  if (Math.abs(rounded - 0.25) < 0.01) numStr = '¼';
  else if (Math.abs(rounded - 0.5) < 0.01) numStr = '½';
  else if (Math.abs(rounded - 0.75) < 0.01) numStr = '¾';
  else if (Math.abs(rounded - 1.5) < 0.01) numStr = '1,5';
  else if (Number.isInteger(rounded)) numStr = String(rounded);
  else numStr = rounded.toFixed(1).replace('.', ',');

  if (!unit) return numStr;
  if (unit === 'g' || unit === 'kg' || unit === 'ml' || unit === 'cl' || unit === 'L') {
    return `${numStr} ${unit}`;
  }
  return `${numStr} ${unit}`;
}

export function mergeShoppingItems(
  existing: ShoppingItem[],
  incoming: Array<Omit<ShoppingItem, 'id' | 'checked'>>,
): ShoppingItem[] {
  const result = existing.map((item) => ({ ...item }));
  for (const add of incoming) {
    const normName = add.name.trim().toLowerCase();
    const normUnit = add.unit.trim().toLowerCase();
    const match = result.find(
      (item) =>
        !item.checked &&
        item.name.trim().toLowerCase() === normName &&
        item.unit.trim().toLowerCase() === normUnit,
    );
    if (match) {
      if (match.quantity !== null && add.quantity !== null) {
        match.quantity = Math.round((match.quantity + add.quantity) * 100) / 100;
      }
      if (add.sourceRecipeTitle && match.sourceRecipeTitle && !match.sourceRecipeTitle.includes(add.sourceRecipeTitle)) {
        match.sourceRecipeTitle = `${match.sourceRecipeTitle}, ${add.sourceRecipeTitle}`;
      }
    } else {
      result.push({
        id: `shop-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name: add.name.trim(),
        quantity: add.quantity,
        unit: add.unit.trim(),
        aisle: add.aisle,
        checked: false,
        sourceRecipeTitle: add.sourceRecipeTitle,
      });
    }
  }
  return result;
}

export function playTimerChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [587.33, 739.99, 880]; // D5 -> F#5 -> A5 warm gentle chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.6);
    });
  } catch {
    // Silent fallback if audio blocked
  }
}

export function formatTimerSeconds(totalSec: number): string {
  const safe = Math.max(0, Math.floor(totalSec));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}
