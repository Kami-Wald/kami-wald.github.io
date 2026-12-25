import sampleCafeUrl from '../../assets/images/focale_sample_cafe_1798083945778.jpg';
import sampleCoastUrl from '../../assets/images/focale_sample_coast_1798083943993.jpg';
import {
  deleteRecord,
  getBlob,
  getRecordsByApp,
  putBlob,
  putRecord,
} from '../../core/storage';
import {
  buildPhotoThumbnail,
  extractHarmonicPalette,
  inspectExifFromBlob,
  loadImageFromBlob,
} from './photoEngine';
import {
  DEFAULT_ADJUSTMENTS,
  DEFAULT_FRAME,
  DEFAULT_WATERMARK,
  type FocalePhoto,
} from './types';

const APP_ID = 'focale' as const;

export function makeFocaleId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

export async function ingestPhotoBlob(blob: Blob, name: string): Promise<FocalePhoto> {
  const id = makeFocaleId('img');
  const blobId = `photo-${id}`;
  const [img, exif] = await Promise.all([
    loadImageFromBlob(blob),
    inspectExifFromBlob(blob),
  ]);
  const palette = extractHarmonicPalette(img, 5);
  const thumbnailDataUrl = buildPhotoThumbnail(img, 480);

  await putBlob(APP_ID, blobId, blob, name);

  const now = Date.now();
  const photo: FocalePhoto = {
    id,
    blobId,
    name,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    fileSize: blob.size,
    mimeType: blob.type || 'image/jpeg',
    thumbnailDataUrl,
    palette,
    exif,
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    masks: [],
    watermark: { ...DEFAULT_WATERMARK },
    frame: { ...DEFAULT_FRAME },
    createdAt: now,
    updatedAt: now,
  };

  await putRecord(APP_ID, 'photos', photo.id, photo);
  return photo;
}

async function seedStarterPhotos(): Promise<FocalePhoto[]> {
  const samples = [
    { url: sampleCoastUrl, name: 'Phare-Bretagne-Soir.jpg' },
    { url: sampleCafeUrl, name: 'Cafe-Matin-Lumiere.jpg' },
  ];
  const created: FocalePhoto[] = [];
  for (const s of samples) {
    try {
      const resp = await fetch(s.url);
      if (!resp.ok) continue;
      const blob = await resp.blob();
      const photo = await ingestPhotoBlob(blob, s.name);
      created.push(photo);
    } catch {
      // Ignore if sample fetch fails offline
    }
  }
  return created;
}

export async function loadFocalePhotos(): Promise<FocalePhoto[]> {
  const records = await getRecordsByApp(APP_ID);
  const photos: FocalePhoto[] = [];
  let initialized = false;

  for (const rec of records) {
    if (rec.collection === 'meta' && rec.id === 'initialized') {
      initialized = true;
    } else if (rec.collection === 'photos') {
      photos.push(rec.data as FocalePhoto);
    }
  }

  if (!initialized && photos.length === 0) {
    const seeded = await seedStarterPhotos();
    await putRecord(APP_ID, 'meta', 'initialized', { done: true, at: Date.now() });
    photos.push(...seeded);
  }

  photos.sort((a, b) => b.updatedAt - a.updatedAt);
  return photos;
}

export async function saveFocalePhoto(photo: FocalePhoto): Promise<void> {
  await putRecord(APP_ID, 'photos', photo.id, photo);
}

export async function deleteFocalePhoto(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'photos', id);
}

export async function loadPhotoOriginalBlob(blobId: string): Promise<Blob | null> {
  const res = await getBlob(APP_ID, blobId);
  return res?.blob ?? null;
}
