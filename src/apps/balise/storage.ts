import {
  deleteRecord,
  getBlob,
  getRecordsByApp,
  putBlob,
  putRecord,
} from '../../core/storage';
import type {
  BaliseNote,
  BaliseNotebook,
  NoteChecklistItem,
  NoteVoiceMemo,
} from './types';

const APP_ID = 'balise' as const;
const EPHEMERAL_MS = 7 * 24 * 60 * 60 * 1000;

export function makeBaliseId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getTodayStamp(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function shiftDateStamp(stamp: string, deltaDays: number): string {
  const d = new Date(`${stamp}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return getTodayStamp(d);
}

export function formatDailyTitle(stamp: string): string {
  const raw = new Date(`${stamp}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function formatDurationClock(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function createStarterNotebooks(): BaliseNotebook[] {
  const now = Date.now();
  return [
    { id: 'nb-perso', name: 'Perso', color: '#4A6B7C', createdAt: now },
    { id: 'nb-idees', name: 'Idées', color: '#C88A2E', createdAt: now + 1 },
    { id: 'nb-maison', name: 'Maison', color: '#4F7E68', createdAt: now + 2 },
    { id: 'nb-travail', name: 'Travail', color: '#6C5494', createdAt: now + 3 },
  ];
}

export function createStarterNotes(): BaliseNote[] {
  const now = Date.now();
  return [
    {
      id: 'note-starter-welcome',
      title: 'Bienvenue dans Balise',
      content:
        'Balise est votre carnet de notes quotidien — simple, rapide et 100 % local.\n\n- Utilisez le **Journal du jour** pour noter en vrac à la date d’aujourd’hui.\n- Basculez sur le **Mur de Post-it** pour vos pense-bêtes colorés.\n- Ajoutez des **mémos vocaux** directement dans n’importe quelle note.\n- Reliez deux notes simplement en écrivant [[Liste rapide du week-end]].\n- Marquez une note comme **Discrète** pour flouter son contenu à l’écran, ou **Éphémère** pour qu’elle s’archive toute seule après 7 jours.',
      checklist: [
        { id: 'chk-w1', text: 'Tester le mode Mur de Post-it', done: false },
        { id: 'chk-w2', text: 'Essayer le bouton micro pour un mémo vocal local', done: false },
      ],
      notebookId: 'nb-perso',
      tags: ['guide', 'astuces'],
      color: 'paper',
      pinned: true,
      discreet: false,
      ephemeral: false,
      isDaily: false,
      voiceMemos: [],
      images: [],
      versions: [],
      status: 'active',
      createdAt: now - 1000,
      updatedAt: now - 1000,
    },
    {
      id: 'note-starter-postit',
      title: 'Liste rapide du week-end',
      content: 'Penser à vérifier les horaires avant de partir.',
      checklist: [
        { id: 'chk-p1', text: 'Pain et fruits au marché', done: true },
        { id: 'chk-p2', text: 'Récupérer le colis au point relais', done: false },
        { id: 'chk-p3', text: 'Arroser les plantes', done: false },
      ],
      notebookId: 'nb-maison',
      tags: ['courses'],
      color: 'yellow',
      pinned: false,
      discreet: false,
      ephemeral: true,
      isDaily: false,
      voiceMemos: [],
      images: [],
      versions: [],
      status: 'active',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export interface BaliseWorkspaceData {
  notebooks: BaliseNotebook[];
  notes: BaliseNote[];
  autoArchivedCount: number;
}

export async function loadBaliseWorkspace(): Promise<BaliseWorkspaceData> {
  const records = await getRecordsByApp(APP_ID);
  const notebooks: BaliseNotebook[] = [];
  const notes: BaliseNote[] = [];
  let initialized = false;

  for (const rec of records) {
    if (rec.collection === 'meta' && rec.id === 'initialized') {
      initialized = true;
    } else if (rec.collection === 'notebooks') {
      notebooks.push(rec.data as BaliseNotebook);
    } else if (rec.collection === 'notes') {
      notes.push(rec.data as BaliseNote);
    }
  }

  if (!initialized && notes.length === 0 && notebooks.length === 0) {
    const starterNb = createStarterNotebooks();
    const starterNotes = createStarterNotes();
    await Promise.all([
      ...starterNb.map((nb) => putRecord(APP_ID, 'notebooks', nb.id, nb)),
      ...starterNotes.map((n) => putRecord(APP_ID, 'notes', n.id, n)),
      putRecord(APP_ID, 'meta', 'initialized', { done: true, at: Date.now() }),
    ]);
    notebooks.push(...starterNb);
    notes.push(...starterNotes);
  }

  // Auto-archive expired ephemeral notes (> 7 days)
  const now = Date.now();
  let autoArchivedCount = 0;
  for (let i = 0; i < notes.length; i += 1) {
    const n = notes[i];
    if (n.status === 'active' && n.ephemeral && now - n.createdAt > EPHEMERAL_MS) {
      const archived: BaliseNote = { ...n, status: 'archived', pinned: false, updatedAt: now };
      notes[i] = archived;
      autoArchivedCount += 1;
      void putRecord(APP_ID, 'notes', archived.id, archived);
    }
  }

  notebooks.sort((a, b) => a.createdAt - b.createdAt);
  notes.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

  return { notebooks, notes, autoArchivedCount };
}

export async function saveBaliseNote(note: BaliseNote): Promise<void> {
  await putRecord(APP_ID, 'notes', note.id, note);
}

export async function deleteBaliseNote(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'notes', id);
}

export async function saveBaliseNotebook(nb: BaliseNotebook): Promise<void> {
  await putRecord(APP_ID, 'notebooks', nb.id, nb);
}

export async function deleteBaliseNotebook(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'notebooks', id);
}

export async function saveVoiceMemoBlob(
  blob: Blob,
  durationSec: number,
): Promise<NoteVoiceMemo> {
  const id = makeBaliseId('voc');
  const ext = blob.type.includes('ogg')
    ? 'ogg'
    : blob.type.includes('mp4')
      ? 'm4a'
      : 'webm';
  const name = `memo-vocal-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.${ext}`;
  const blobId = `voice-${id}`;
  await putBlob(APP_ID, blobId, blob, name);
  return {
    id,
    blobId,
    name,
    durationSec: Math.max(1, Math.round(durationSec)),
    mimeType: blob.type || 'audio/webm',
    createdAt: Date.now(),
  };
}

export async function loadVoiceMemoBlob(blobId: string): Promise<Blob | null> {
  const res = await getBlob(APP_ID, blobId);
  return res?.blob ?? null;
}

export function compressBaliseImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Impossible de lire cette image.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Format image non pris en charge.'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Image invalide.'));
      img.onload = () => {
        const maxSide = 1000;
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
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Extracts [[Note Title]] references and resolves both outgoing links & incoming backlinks.
 */
export function resolveLinkedNotes(
  note: BaliseNote,
  allNotes: BaliseNote[],
): { outgoing: BaliseNote[]; incoming: BaliseNote[]; unresolvedTitles: string[] } {
  const activePool = allNotes.filter((n) => n.status !== 'trashed' && n.id !== note.id);
  const byLowerTitle = new Map<string, BaliseNote>();
  for (const n of activePool) {
    const key = n.title.trim().toLowerCase();
    if (key) byLowerTitle.set(key, n);
  }

  const outgoingMap = new Map<string, BaliseNote>();
  const unresolvedSet = new Set<string>();
  const linkRegex = /\[\[([^\]]+)\]\]/g;
  let m: RegExpExecArray | null;
  while ((m = linkRegex.exec(note.content)) !== null) {
    const rawTitle = m[1].trim();
    if (!rawTitle) continue;
    const match = byLowerTitle.get(rawTitle.toLowerCase());
    if (match) outgoingMap.set(match.id, match);
    else unresolvedSet.add(rawTitle);
  }

  const myTitle = note.title.trim().toLowerCase();
  const incoming: BaliseNote[] = [];
  if (myTitle) {
    for (const candidate of activePool) {
      if (candidate.content.toLowerCase().includes(`[[${myTitle}]]`)) {
        incoming.push(candidate);
      }
    }
  }

  return {
    outgoing: Array.from(outgoingMap.values()),
    incoming,
    unresolvedTitles: Array.from(unresolvedSet),
  };
}

/** Extracts safe http/https URLs from note text for clean 1-click chips. */
export function extractSafeUrls(content: string): string[] {
  const matches = content.match(/https?:\/\/[^\s<>()[\]"']+/gi) ?? [];
  const unique = new Set<string>();
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?]+$/, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        unique.add(parsed.toString());
      }
    } catch {
      // Ignore invalid URL
    }
  }
  return Array.from(unique).slice(0, 8);
}

/** Exports a note to clean Joplin / Standard Notes compatible Markdown. */
export function exportNoteAsMarkdown(note: BaliseNote): string {
  const parts: string[] = [];
  if (note.title.trim()) parts.push(`# ${note.title.trim()}`, '');
  if (note.tags.length > 0) {
    parts.push(`*Étiquettes : ${note.tags.map((t) => `#${t}`).join(' ')}*`, '');
  }
  if (note.content.trim()) parts.push(note.content.trim(), '');
  if (note.checklist.length > 0) {
    parts.push(
      ...note.checklist.map((item) => `- [${item.done ? 'x' : ' '}] ${item.text}`),
      '',
    );
  }
  return parts.join('\n').trim() + '\n';
}

/** Imports a .md or .txt file into a BaliseNote, extracting title & - [ ] checklists cleanly. */
export function parseImportedMarkdownNote(
  rawText: string,
  filename: string,
  defaultNotebookId: string,
): BaliseNote {
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  let title = filename.replace(/\.(md|markdown|txt)$/i, '').trim() || 'Note importée';
  const bodyLines: string[] = [];
  const checklist: NoteChecklistItem[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && line.startsWith('# ')) {
      title = line.slice(2).trim() || title;
      continue;
    }
    const chkMatch = /^\s*[-*]\s+\[([ xX])\]\s+(.+)$/.exec(line);
    if (chkMatch) {
      checklist.push({
        id: makeBaliseId('chk'),
        done: chkMatch[1].toLowerCase() === 'x',
        text: chkMatch[2].trim(),
      });
    } else {
      bodyLines.push(line);
    }
  }

  const now = Date.now();
  return {
    id: makeBaliseId('note'),
    title,
    content: bodyLines.join('\n').trim(),
    checklist,
    notebookId: defaultNotebookId,
    tags: [],
    color: 'paper',
    pinned: false,
    discreet: false,
    ephemeral: false,
    isDaily: false,
    voiceMemos: [],
    images: [],
    versions: [],
    status: 'active',
    createdAt: now,
    updatedAt: now,
  };
}
