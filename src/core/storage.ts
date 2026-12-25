import { DEFAULT_APP_ORDER } from './registry';
import type {
  AppId,
  RecentItem,
  SafetyBackupSummary,
  SkouarSettings,
  StoredBlobMeta,
  StoredRecord,
} from './types';

const DB_NAME = 'skouar_suite_db';
const DB_VERSION = 1;

const STORE_RECORDS = 'records';
const STORE_BLOBS = 'blobs';
const STORE_SETTINGS = 'settings';
const STORE_RECENTS = 'recents';
const STORE_SAFETY = 'safety_backups';

interface StoredBlobEntry extends StoredBlobMeta {
  blob?: Blob;
}

interface SafetyBackupEntry extends SafetyBackupSummary {
  blob: Blob;
}

export const DEFAULT_SETTINGS: SkouarSettings = {
  theme: 'system',
  accent: 'sapin',
  logoVariant: 'square-s',
  sidebarWidth: 236,
  launcherView: 'tiles',
  appOrder: [...DEFAULT_APP_ORDER],
  pinnedApps: ['marge', 'cockpit', 'karneto'],
};

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_RECORDS)) {
        const records = db.createObjectStore(STORE_RECORDS, { keyPath: 'key' });
        records.createIndex('by_app', 'appId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_BLOBS)) {
        const blobs = db.createObjectStore(STORE_BLOBS, { keyPath: 'key' });
        blobs.createIndex('by_app', 'appId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SETTINGS)) {
        db.createObjectStore(STORE_SETTINGS, { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains(STORE_RECENTS)) {
        const recents = db.createObjectStore(STORE_RECENTS, { keyPath: 'id' });
        recents.createIndex('by_opened', 'openedAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SAFETY)) {
        db.createObjectStore(STORE_SAFETY, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Impossible d’ouvrir la base locale Skouar.'));
    };
  });
  return dbPromise;
}

function txPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Erreur IndexedDB'));
  });
}

async function getOpfsDir(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.getDirectory !== 'function'
    ) {
      return null;
    }
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle('skouar-blobs', { create: true });
  } catch {
    return null;
  }
}

export async function isOpfsAvailable(): Promise<boolean> {
  const dir = await getOpfsDir();
  return dir !== null;
}

export async function loadSettings(): Promise<SkouarSettings> {
  const db = await openDb();
  const tx = db.transaction(STORE_SETTINGS, 'readonly');
  const row = await txPromise<{ key: string; value: Partial<SkouarSettings> } | undefined>(
    tx.objectStore(STORE_SETTINGS).get('global'),
  );
  if (!row?.value) {
    return { ...DEFAULT_SETTINGS };
  }
  // Ensure every registered app exists in appOrder even after future additions
  const savedOrder = Array.isArray(row.value.appOrder) ? row.value.appOrder : [];
  const validSaved = savedOrder.filter((id): id is AppId =>
    DEFAULT_APP_ORDER.includes(id as AppId),
  );
  const missing = DEFAULT_APP_ORDER.filter((id) => !validSaved.includes(id));

  return {
    ...DEFAULT_SETTINGS,
    ...row.value,
    appOrder: [...validSaved, ...missing],
    pinnedApps: Array.isArray(row.value.pinnedApps)
      ? row.value.pinnedApps.filter((id): id is AppId => DEFAULT_APP_ORDER.includes(id as AppId))
      : DEFAULT_SETTINGS.pinnedApps,
  };
}

export async function saveSettings(settings: SkouarSettings): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_SETTINGS, 'readwrite');
  await txPromise(tx.objectStore(STORE_SETTINGS).put({ key: 'global', value: settings }));
}

export async function putRecord<T>(
  appId: AppId,
  collection: string,
  id: string,
  data: T,
  schemaVersion = 1,
): Promise<StoredRecord<T>> {
  const db = await openDb();
  const record: StoredRecord<T> = {
    key: `${appId}:${collection}:${id}`,
    appId,
    collection,
    id,
    data,
    schemaVersion,
    updatedAt: Date.now(),
  };
  const tx = db.transaction(STORE_RECORDS, 'readwrite');
  await txPromise(tx.objectStore(STORE_RECORDS).put(record));
  return record;
}

export async function getRecordsByApp(appId?: AppId): Promise<StoredRecord[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECORDS, 'readonly');
  const store = tx.objectStore(STORE_RECORDS);
  if (!appId) {
    return txPromise<StoredRecord[]>(store.getAll());
  }
  return txPromise<StoredRecord[]>(store.index('by_app').getAll(appId));
}

export async function deleteRecord(appId: AppId, collection: string, id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECORDS, 'readwrite');
  await txPromise(tx.objectStore(STORE_RECORDS).delete(`${appId}:${collection}:${id}`));
}

export async function clearAppRecords(appId: AppId): Promise<void> {
  const records = await getRecordsByApp(appId);
  const db = await openDb();
  const tx = db.transaction(STORE_RECORDS, 'readwrite');
  const store = tx.objectStore(STORE_RECORDS);
  await Promise.all(records.map((r) => txPromise(store.delete(r.key))));
}

function safeOpfsFilename(key: string): string {
  return key.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function putBlob(
  appId: AppId,
  blobId: string,
  blob: Blob,
  name: string,
): Promise<StoredBlobMeta> {
  const key = `${appId}:${blobId}`;
  let storageBackend: 'opfs' | 'idb' = 'idb';
  const opfsDir = await getOpfsDir();

  if (opfsDir) {
    try {
      const fileHandle = await opfsDir.getFileHandle(safeOpfsFilename(key), { create: true });
      const writable = await fileHandle.createWritable();
      await writable.write(blob);
      await writable.close();
      storageBackend = 'opfs';
    } catch {
      storageBackend = 'idb';
    }
  }

  const entry: StoredBlobEntry = {
    key,
    appId,
    blobId,
    name,
    mimeType: blob.type || 'application/octet-stream',
    size: blob.size,
    storageBackend,
    createdAt: Date.now(),
    blob: storageBackend === 'idb' ? blob : undefined,
  };

  const db = await openDb();
  const tx = db.transaction(STORE_BLOBS, 'readwrite');
  await txPromise(tx.objectStore(STORE_BLOBS).put(entry));

  const { blob: _omit, ...meta } = entry;
  return meta;
}

export async function getBlob(
  appId: AppId,
  blobId: string,
): Promise<{ meta: StoredBlobMeta; blob: Blob } | null> {
  const key = `${appId}:${blobId}`;
  const db = await openDb();
  const tx = db.transaction(STORE_BLOBS, 'readonly');
  const entry = await txPromise<StoredBlobEntry | undefined>(tx.objectStore(STORE_BLOBS).get(key));
  if (!entry) return null;

  let resolvedBlob: Blob | undefined = entry.blob;
  if (entry.storageBackend === 'opfs') {
    const opfsDir = await getOpfsDir();
    if (opfsDir) {
      try {
        const fileHandle = await opfsDir.getFileHandle(safeOpfsFilename(key));
        resolvedBlob = await fileHandle.getFile();
      } catch {
        resolvedBlob = entry.blob;
      }
    }
  }
  if (!resolvedBlob) return null;

  const { blob: _omit, ...meta } = entry;
  return { meta, blob: resolvedBlob };
}

export async function getBlobMetasByApp(appId?: AppId): Promise<StoredBlobMeta[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_BLOBS, 'readonly');
  const store = tx.objectStore(STORE_BLOBS);
  const rows = appId
    ? await txPromise<StoredBlobEntry[]>(store.index('by_app').getAll(appId))
    : await txPromise<StoredBlobEntry[]>(store.getAll());
  return rows.map(({ blob: _omit, ...meta }) => meta);
}

export async function clearAppBlobs(appId: AppId): Promise<void> {
  const metas = await getBlobMetasByApp(appId);
  const opfsDir = await getOpfsDir();
  if (opfsDir) {
    for (const meta of metas) {
      if (meta.storageBackend === 'opfs') {
        try {
          await opfsDir.removeEntry(safeOpfsFilename(meta.key));
        } catch {
          // Ignore missing OPFS entry during cleanup
        }
      }
    }
  }
  const db = await openDb();
  const tx = db.transaction(STORE_BLOBS, 'readwrite');
  const store = tx.objectStore(STORE_BLOBS);
  await Promise.all(metas.map((m) => txPromise(store.delete(m.key))));
}

export async function pushRecentItem(item: Omit<RecentItem, 'openedAt'>): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECENTS, 'readwrite');
  await txPromise(
    tx.objectStore(STORE_RECENTS).put({
      ...item,
      openedAt: Date.now(),
    }),
  );
}

export async function getRecentItems(limit = 6): Promise<RecentItem[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECENTS, 'readonly');
  const all = await txPromise<RecentItem[]>(tx.objectStore(STORE_RECENTS).getAll());
  return all.sort((a, b) => b.openedAt - a.openedAt).slice(0, limit);
}

export async function removeRecentItem(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(STORE_RECENTS, 'readwrite');
  await txPromise(tx.objectStore(STORE_RECENTS).delete(id));
}

export async function saveSafetyBackup(
  scope: 'suite' | AppId,
  reason: string,
  blob: Blob,
): Promise<SafetyBackupSummary> {
  const entry: SafetyBackupEntry = {
    id: `safety-${Date.now()}`,
    createdAt: Date.now(),
    reason,
    scope,
    size: blob.size,
    blob,
  };
  const db = await openDb();
  const tx = db.transaction(STORE_SAFETY, 'readwrite');
  const store = tx.objectStore(STORE_SAFETY);
  await txPromise(store.put(entry));

  // Keep only the 5 most recent local safety copies to protect storage quota
  const all = await txPromise<SafetyBackupEntry[]>(store.getAll());
  const sorted = all.sort((a, b) => b.createdAt - a.createdAt);
  for (const stale of sorted.slice(5)) {
    await txPromise(store.delete(stale.id));
  }

  const { blob: _omit, ...summary } = entry;
  return summary;
}

export async function listSafetyBackups(): Promise<SafetyBackupSummary[]> {
  const db = await openDb();
  const tx = db.transaction(STORE_SAFETY, 'readonly');
  const all = await txPromise<SafetyBackupEntry[]>(tx.objectStore(STORE_SAFETY).getAll());
  return all
    .sort((a, b) => b.createdAt - a.createdAt)
    .map(({ blob: _omit, ...summary }) => summary);
}

export async function getSafetyBackupBlob(id: string): Promise<Blob | null> {
  const db = await openDb();
  const tx = db.transaction(STORE_SAFETY, 'readonly');
  const entry = await txPromise<SafetyBackupEntry | undefined>(tx.objectStore(STORE_SAFETY).get(id));
  return entry?.blob ?? null;
}

export async function resetAllLocalData(): Promise<void> {
  const opfsDir = await getOpfsDir();
  if (opfsDir) {
    try {
      const root = await navigator.storage.getDirectory();
      await root.removeEntry('skouar-blobs', { recursive: true });
    } catch {
      // Ignore if OPFS directory doesn't exist
    }
  }
  const db = await openDb();
  const tx = db.transaction(
    [STORE_RECORDS, STORE_BLOBS, STORE_SETTINGS, STORE_RECENTS, STORE_SAFETY],
    'readwrite',
  );
  await Promise.all([
    txPromise(tx.objectStore(STORE_RECORDS).clear()),
    txPromise(tx.objectStore(STORE_BLOBS).clear()),
    txPromise(tx.objectStore(STORE_SETTINGS).clear()),
    txPromise(tx.objectStore(STORE_RECENTS).clear()),
    txPromise(tx.objectStore(STORE_SAFETY).clear()),
  ]);
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (
      typeof navigator === 'undefined' ||
      !navigator.storage ||
      typeof navigator.storage.persist !== 'function'
    ) {
      return false;
    }
    if (typeof navigator.storage.persisted === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return true;
    }
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function getStorageQuota(): Promise<{
  usage: number | null;
  quota: number | null;
}> {
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      return {
        usage: typeof est.usage === 'number' ? est.usage : null,
        quota: typeof est.quota === 'number' ? est.quota : null,
      };
    }
  } catch {
    // Ignore estimate failure
  }
  return { usage: null, quota: null };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} Mo`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} Go`;
}
