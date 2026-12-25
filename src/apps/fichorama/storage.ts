import { deleteRecord, getRecordsByApp, putRecord } from '../../core/storage';
import {
  createBuiltinCategories,
  createStarterCollections,
  createStarterSheets,
} from './defaults';
import {
  RECOMMEND_LABELS,
  STATUS_LABELS,
  type FichoramaCategory,
  type FichoramaCollection,
  type FichoramaSheet,
} from './types';

const APP_ID = 'fichorama' as const;

export function makeFichoramaId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export interface FichoramaWorkspaceData {
  categories: FichoramaCategory[];
  collections: FichoramaCollection[];
  sheets: FichoramaSheet[];
}

export async function loadFichoramaWorkspace(): Promise<FichoramaWorkspaceData> {
  const records = await getRecordsByApp(APP_ID);

  const categories: FichoramaCategory[] = [];
  const collections: FichoramaCollection[] = [];
  const sheets: FichoramaSheet[] = [];
  let initialized = false;

  for (const rec of records) {
    if (rec.collection === 'meta' && rec.id === 'initialized') {
      initialized = true;
    } else if (rec.collection === 'categories') {
      categories.push(rec.data as FichoramaCategory);
    } else if (rec.collection === 'collections') {
      collections.push(rec.data as FichoramaCollection);
    } else if (rec.collection === 'sheets') {
      sheets.push(rec.data as FichoramaSheet);
    }
  }

  const builtins = createBuiltinCategories();
  if (categories.length === 0) {
    for (const cat of builtins) {
      await putRecord(APP_ID, 'categories', cat.id, cat);
      categories.push(cat);
    }
  } else {
    // Seamlessly add any newly introduced built-in category (e.g. Musées & Expos)
    for (const builtin of builtins) {
      const existing = categories.find((c) => c.id === builtin.id);
      if (!existing) {
        await putRecord(APP_ID, 'categories', builtin.id, builtin);
        categories.push(builtin);
      } else if (builtin.id === 'cat-recipes') {
        const traitsField = existing.fields.find((f) => f.key === 'traits');
        if (traitsField && Array.isArray(traitsField.options)) {
          let changed = false;
          for (const extra of ['Vegan', 'Sans cuisson']) {
            if (!traitsField.options.includes(extra)) {
              traitsField.options.push(extra);
              changed = true;
            }
          }
          if (changed) await putRecord(APP_ID, 'categories', existing.id, existing);
        }
      } else if (builtin.id === 'cat-books') {
        const authorField = existing.fields.find((f) => f.key === 'author');
        if (authorField?.placeholder && /Grimaldi|Damasio/i.test(authorField.placeholder)) {
          authorField.placeholder = 'Nom de l’auteur ou de l’autrice…';
          await putRecord(APP_ID, 'categories', existing.id, existing);
        }
      }
    }
  }

  if (!initialized) {
    const starterCols = createStarterCollections();
    for (const col of starterCols) {
      await putRecord(APP_ID, 'collections', col.id, col);
      collections.push(col);
    }
    const starterSheets = createStarterSheets();
    for (const sheet of starterSheets) {
      await putRecord(APP_ID, 'sheets', sheet.id, sheet);
      sheets.push(sheet);
    }
    await putRecord(APP_ID, 'meta', 'initialized', { done: true, at: Date.now() });
  }

  categories.sort((a, b) => a.order - b.order);
  collections.sort((a, b) => a.createdAt - b.createdAt);
  sheets.sort((a, b) => b.updatedAt - a.updatedAt);

  return { categories, collections, sheets };
}

export async function saveFichoramaCategory(cat: FichoramaCategory): Promise<void> {
  await putRecord(APP_ID, 'categories', cat.id, cat);
}

export async function deleteFichoramaCategory(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'categories', id);
}

export async function saveFichoramaCollection(col: FichoramaCollection): Promise<void> {
  await putRecord(APP_ID, 'collections', col.id, col);
}

export async function deleteFichoramaCollection(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'collections', id);
}

export async function saveFichoramaSheet(sheet: FichoramaSheet): Promise<void> {
  await putRecord(APP_ID, 'sheets', sheet.id, sheet);
}

export async function deleteFichoramaSheet(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'sheets', id);
}

/**
 * Compresses an uploaded image cleanly in browser memory (max 900px, JPEG 0.82)
 * so local photos stay sharp while keeping IndexedDB & ZIP backups light.
 */
export function compressImageFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture de l’image impossible.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Format d’image non pris en charge.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide.'));
      img.onload = () => {
        const maxSide = 900;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Smart search across title, review, tags, recommendedBy, category name,
 * and EVERY dedicated field value (cities, platforms, player counts, genres, etc.).
 */
export function matchesSmartSearch(
  sheet: FichoramaSheet,
  rawQuery: string,
  category?: FichoramaCategory,
): boolean {
  const tokens = normalizeSearch(rawQuery)
    .split(/\s+/)
    .filter((t) => t.length > 0);
  if (tokens.length === 0) return true;

  const fieldTexts: string[] = [];
  for (const val of Object.values(sheet.fields ?? {})) {
    if (Array.isArray(val)) fieldTexts.push(...val);
    else if (typeof val === 'string' && val.trim()) fieldTexts.push(val);
  }

  const haystack = normalizeSearch(
    [
      sheet.title,
      sheet.review,
      sheet.recommendedBy,
      sheet.tags.join(' '),
      category?.name ?? '',
      STATUS_LABELS[sheet.status],
      sheet.recommend ? RECOMMEND_LABELS[sheet.recommend] : '',
      fieldTexts.join(' '),
    ].join(' '),
  );

  return tokens.every((tok) => haystack.includes(tok));
}

export function sanitizeSafeUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function formatRatingFr(rating: number | null): string {
  if (rating === null || !Number.isFinite(rating)) return '—';
  return `${String(rating).replace('.', ',')}/10`;
}

export function formatSheetsAsMarkdown(
  title: string,
  sheets: FichoramaSheet[],
  categoriesById: Map<string, FichoramaCategory>,
): string {
  const lines: string[] = [`# ${title}`, ''];
  for (const s of sheets) {
    const cat = categoriesById.get(s.categoryId);
    const ratingPart = s.rating !== null ? ` — **${formatRatingFr(s.rating)}**` : '';
    const catPart = cat ? ` _(${cat.name})_` : '';
    lines.push(`## ${s.title}${catPart}${ratingPart}`);

    const metaBits: string[] = [];
    if (cat) {
      for (const f of cat.fields) {
        const val = s.fields[f.key];
        if (Array.isArray(val) && val.length > 0) {
          metaBits.push(`${f.label} : ${val.join(', ')}`);
        } else if (typeof val === 'string' && val.trim()) {
          metaBits.push(`${f.label} : ${val.trim()}`);
        }
      }
    }
    if (s.recommend) metaBits.push(RECOMMEND_LABELS[s.recommend]);
    if (s.recommendedBy.trim()) metaBits.push(`Conseillé par : ${s.recommendedBy.trim()}`);
    if (metaBits.length > 0) lines.push(metaBits.join(' · '));

    const safeUrl = sanitizeSafeUrl(s.url);
    if (safeUrl) lines.push(`Lien : ${safeUrl}`);
    if (s.review.trim()) lines.push('', s.review.trim());
    lines.push('');
  }
  return lines.join('\n');
}
