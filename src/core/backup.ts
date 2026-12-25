import JSZip from 'jszip';
import {
  decryptBytes,
  encryptBytes,
  isWebCryptoAvailable,
  type EncryptedEnvelope,
} from './crypto';
import { APP_REGISTRY, DEFAULT_APP_ORDER, getAppById } from './registry';
import {
  clearAppBlobs,
  clearAppRecords,
  getBlob,
  getBlobMetasByApp,
  getRecordsByApp,
  loadSettings,
  putBlob,
  putRecord,
  saveSafetyBackup,
  saveSettings,
} from './storage';
import type {
  AppId,
  BackupImpactPreview,
  BackupManifest,
  SkouarSettings,
  StoredRecord,
} from './types';

export interface ParsedBackupArchive {
  manifest: BackupManifest;
  records: StoredRecord[];
  blobs: Array<{
    appId: AppId;
    blobId: string;
    name: string;
    mimeType: string;
    blob: Blob;
  }>;
  settings?: SkouarSettings;
  preview: BackupImpactPreview;
}

export async function createBackupZip(options: {
  scope: 'suite' | AppId;
  password?: string;
}): Promise<{ blob: Blob; filename: string; manifest: BackupManifest }> {
  const { scope, password } = options;
  const targetApps: AppId[] = scope === 'suite' ? [...DEFAULT_APP_ORDER] : [scope];
  const records =
    scope === 'suite' ? await getRecordsByApp() : await getRecordsByApp(scope);
  const blobMetas =
    scope === 'suite' ? await getBlobMetasByApp() : await getBlobMetasByApp(scope);

  const zip = new JSZip();

  const recordsByApp: Record<string, StoredRecord[]> = {};
  for (const record of records) {
    if (!recordsByApp[record.appId]) recordsByApp[record.appId] = [];
    recordsByApp[record.appId].push(record);
  }

  for (const [appId, appRecords] of Object.entries(recordsByApp)) {
    zip.file(`records/${appId}.json`, JSON.stringify(appRecords, null, 2));
  }

  const blobIndex: Array<{
    appId: AppId;
    blobId: string;
    name: string;
    mimeType: string;
    path: string;
  }> = [];

  for (const meta of blobMetas) {
    const fetched = await getBlob(meta.appId, meta.blobId);
    if (!fetched) continue;
    const path = `blobs/${meta.appId}/${meta.blobId}`;
    zip.file(path, fetched.blob);
    blobIndex.push({
      appId: meta.appId,
      blobId: meta.blobId,
      name: meta.name,
      mimeType: meta.mimeType,
      path,
    });
  }

  if (blobIndex.length > 0) {
    zip.file('blobs/index.json', JSON.stringify(blobIndex, null, 2));
  }

  const includesSettings = scope === 'suite';
  if (includesSettings) {
    const settings = await loadSettings();
    zip.file('settings.json', JSON.stringify(settings, null, 2));
  }

  const manifest: BackupManifest = {
    format: 'skouar-backup',
    version: 1,
    createdAt: new Date().toISOString(),
    scope,
    appIds: targetApps,
    recordCount: records.length,
    blobCount: blobIndex.length,
    includesSettings,
    encrypted: Boolean(password && password.trim().length > 0),
  };

  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  const dateStamp = new Date().toISOString().slice(0, 10);
  const scopeSlug =
    scope === 'suite'
      ? 'complet'
      : getAppById(scope)
          .name.toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '-');

  if (password && password.trim().length > 0) {
    if (!isWebCryptoAvailable()) {
      throw new Error('Le chiffrement local n’est pas disponible sur ce navigateur.');
    }
    const rawZipBytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    const envelope = await encryptBytes(rawZipBytes, password.trim());
    const outerZip = new JSZip();
    outerZip.file('manifest.json', JSON.stringify(manifest, null, 2));
    outerZip.file('payload.skouar.enc.json', JSON.stringify(envelope));
    const encryptedBlob = await outerZip.generateAsync({ type: 'blob' });
    return {
      blob: encryptedBlob,
      filename: `skouar-sauvegarde-${scopeSlug}-${dateStamp}.chiffre.zip`,
      manifest,
    };
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  return {
    blob,
    filename: `skouar-sauvegarde-${scopeSlug}-${dateStamp}.zip`,
    manifest,
  };
}

export async function inspectBackupZip(
  file: Blob,
  password?: string,
): Promise<{ needsPassword: true; manifest: BackupManifest } | { needsPassword: false; parsed: ParsedBackupArchive }> {
  let outerZip: JSZip;
  try {
    outerZip = await JSZip.loadAsync(file);
  } catch {
    throw new Error('Ce fichier n’est pas une archive ZIP valide.');
  }

  const manifestFile = outerZip.file('manifest.json');
  if (!manifestFile) {
    throw new Error('Archive incompatible : manifest.json introuvable.');
  }

  let manifest: BackupManifest;
  try {
    manifest = JSON.parse(await manifestFile.async('string')) as BackupManifest;
  } catch {
    throw new Error('Archive endommagée : manifest.json illisible.');
  }
  if (manifest.format !== 'skouar-backup') {
    throw new Error('Cette archive ne provient pas de Skouar.');
  }
  if (manifest.scope !== 'suite' && !DEFAULT_APP_ORDER.includes(manifest.scope)) {
    throw new Error('Périmètre de sauvegarde inconnu ou incompatible.');
  }

  let workingZip = outerZip;
  const encryptedEntry = outerZip.file('payload.skouar.enc.json');
  if (encryptedEntry) {
    if (!password || password.trim().length === 0) {
      return { needsPassword: true, manifest };
    }
    const envelope = JSON.parse(await encryptedEntry.async('string')) as EncryptedEnvelope;
    try {
      const decryptedBytes = await decryptBytes(envelope, password.trim());
      workingZip = await JSZip.loadAsync(decryptedBytes);
    } catch {
      throw new Error('Mot de passe incorrect ou archive endommagée.');
    }
  }

  const records: StoredRecord[] = [];
  const perAppCounts: Record<string, { records: number; blobs: number }> = {};

  for (const app of APP_REGISTRY) {
    const fileEntry = workingZip.file(`records/${app.id}.json`);
    if (!fileEntry) continue;
    const parsedRecords = JSON.parse(await fileEntry.async('string')) as StoredRecord[];
    if (Array.isArray(parsedRecords)) {
      records.push(...parsedRecords);
      perAppCounts[app.id] = {
        records: parsedRecords.length,
        blobs: perAppCounts[app.id]?.blobs ?? 0,
      };
    }
  }

  const blobs: ParsedBackupArchive['blobs'] = [];
  const blobIndexFile = workingZip.file('blobs/index.json');
  if (blobIndexFile) {
    const indexList = JSON.parse(await blobIndexFile.async('string')) as Array<{
      appId: AppId;
      blobId: string;
      name: string;
      mimeType: string;
      path: string;
    }>;
    for (const item of indexList) {
      const entry = workingZip.file(item.path);
      if (!entry) continue;
      const raw = await entry.async('blob');
      blobs.push({
        appId: item.appId,
        blobId: item.blobId,
        name: item.name,
        mimeType: item.mimeType,
        blob: new Blob([raw], { type: item.mimeType }),
      });
      if (!perAppCounts[item.appId]) perAppCounts[item.appId] = { records: 0, blobs: 0 };
      perAppCounts[item.appId].blobs += 1;
    }
  }

  let settings: SkouarSettings | undefined;
  const settingsFile = workingZip.file('settings.json');
  if (settingsFile && manifest.includesSettings) {
    settings = JSON.parse(await settingsFile.async('string')) as SkouarSettings;
  }

  // Compute how many existing records would be replaced inside the scope
  const affectedScopeApps =
    manifest.scope === 'suite' ? DEFAULT_APP_ORDER : [manifest.scope];
  const existing =
    manifest.scope === 'suite'
      ? await getRecordsByApp()
      : await getRecordsByApp(manifest.scope);

  const warnings: string[] = [];
  if (manifest.scope === 'suite') {
    warnings.push(
      'Une restauration complète remplace les données et réglages de toute la suite par cette archive.',
    );
  } else {
    const scopeLabel = getAppById(manifest.scope).name;
    warnings.push(
      `Restauration ciblée : seule l’application « ${scopeLabel} » sera modifiée. Les autres apps et les réglages communs restent intacts.`,
    );
  }
  if (existing.length > 0) {
    warnings.push(
      `Une copie de sécurité locale de vos ${existing.length} éléments actuels sera créée automatiquement avant toute écriture.`,
    );
  }

  const preview: BackupImpactPreview = {
    manifest: {
      ...manifest,
      appIds: affectedScopeApps,
    },
    perAppCounts,
    existingAffectedRecords: existing.length,
    warnings,
  };

  return {
    needsPassword: false,
    parsed: {
      manifest,
      records,
      blobs,
      settings,
      preview,
    },
  };
}

export async function restoreParsedBackup(
  parsed: ParsedBackupArchive,
  options?: { downloadSafetyCopy?: boolean },
): Promise<{ safetyId: string }> {
  const scope = parsed.manifest.scope;

  // 1. Always create an automatic safety copy BEFORE mutating any data
  const safety = await createBackupZip({ scope });
  const safetyLabel = scope === 'suite' ? 'toute la suite' : getAppById(scope).name;
  const savedSafety = await saveSafetyBackup(
    scope,
    `Copie auto avant restauration (${safetyLabel})`,
    safety.blob,
  );

  if (options?.downloadSafetyCopy) {
    triggerBlobDownload(safety.blob, `secours-${safety.filename}`);
  }

  // 2. Clear only the apps in scope (strict isolation!)
  const appsToReplace: AppId[] =
    scope === 'suite' ? [...DEFAULT_APP_ORDER] : [scope];

  for (const appId of appsToReplace) {
    await clearAppRecords(appId);
    await clearAppBlobs(appId);
  }

  // 3. Write restored records & blobs
  for (const rec of parsed.records) {
    if (!appsToReplace.includes(rec.appId)) continue;
    await putRecord(rec.appId, rec.collection, rec.id, rec.data, rec.schemaVersion);
  }

  for (const item of parsed.blobs) {
    if (!appsToReplace.includes(item.appId)) continue;
    await putBlob(item.appId, item.blobId, item.blob, item.name);
  }

  if (scope === 'suite' && parsed.settings) {
    await saveSettings(parsed.settings);
  }

  return { safetyId: savedSafety.id };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
