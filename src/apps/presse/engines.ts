import { Mp3Encoder } from '@breezystack/lamejs';
import { applyPalette, GIFEncoder, quantize } from 'gifenc';
import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { degrees, PDFDocument, rgb, StandardFonts } from 'pdf-lib';
import { parseDocxFile, parseXlsxFile } from './officeParser';
import {
  computeOutputFilename,
  type AspectCropPreset,
  type BatchRenameConfig,
  type ConversionOptions,
  type ConvertedOutput,
  type QueueItem,
  type TargetFormat,
} from './types';
import { vectorizeCanvasToSvg } from './vectorize';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function sanitizePdfWinAnsi(text: string): string {
  return text
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/[—–]/g, '-')
    .replace(/[^\x20-\xFF]/g, ' ');
}

// ---------------------------------------------------------------------------
// HEIC / HEIF Offline Decoding (lazy-loaded on demand)
// ---------------------------------------------------------------------------

function isHeicBlobOrFile(blob: Blob, ext?: string): boolean {
  if (ext === 'heic' || ext === 'heif') return true;
  if (blob instanceof File) {
    const lower = blob.name.toLowerCase();
    if (lower.endsWith('.heic') || lower.endsWith('.heif')) return true;
  }
  return blob.type === 'image/heic' || blob.type === 'image/heif';
}

async function decodeHeicToPngBlob(file: Blob): Promise<Blob> {
  const mod = await import('heic2any');
  const heic2any = mod.default ?? (mod as unknown as typeof mod.default);
  const res = await heic2any({ blob: file, toType: 'image/png', quality: 0.95 });
  return Array.isArray(res) ? res[0] : res;
}

// ---------------------------------------------------------------------------
// Image Helpers (Load, Aspect Crop, Watermark, Upscale + Sharpen, ICO, SVG, GIF)
// ---------------------------------------------------------------------------

async function loadImageElement(file: Blob, detectedExt?: string): Promise<HTMLImageElement> {
  let workingBlob = file;
  if (isHeicBlobOrFile(file, detectedExt)) {
    workingBlob = await decodeHeicToPngBlob(file);
  }
  const url = URL.createObjectURL(workingBlob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Impossible de décoder cette image dans le navigateur.'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function readImagePreviewAndDimensions(
  file: File,
  detectedExt?: string,
): Promise<{ previewUrl: string; width: number; height: number }> {
  const img = await loadImageElement(file, detectedExt);
  const w = img.naturalWidth || img.width || 1;
  const h = img.naturalHeight || img.height || 1;
  const thumbMax = 240;
  const ratio = Math.min(1, thumbMax / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * ratio));
  canvas.height = Math.max(1, Math.round(h * ratio));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  }
  return {
    previewUrl: canvas.toDataURL('image/webp', 0.8),
    width: w,
    height: h,
  };
}

function computeAspectCropRect(
  srcW: number,
  srcH: number,
  preset: AspectCropPreset,
): { sx: number; sy: number; sw: number; sh: number } {
  if (preset === 'none') return { sx: 0, sy: 0, sw: srcW, sh: srcH };
  const ratioMap: Record<Exclude<AspectCropPreset, 'none'>, number> = {
    '1:1': 1,
    '16:9': 16 / 9,
    '4:3': 4 / 3,
    '3:2': 3 / 2,
    '9:16': 9 / 16,
    banner: 3 / 1,
  };
  const targetRatio = ratioMap[preset];
  const srcRatio = srcW / Math.max(1, srcH);

  if (srcRatio > targetRatio) {
    const sw = Math.max(1, Math.round(srcH * targetRatio));
    return { sx: Math.round((srcW - sw) / 2), sy: 0, sw, sh: srcH };
  }
  const sh = Math.max(1, Math.round(srcW / targetRatio));
  return { sx: 0, sy: Math.round((srcH - sh) / 2), sw: srcW, sh };
}

function drawSecurityWatermarkOnCanvas(
  canvas: HTMLCanvasElement,
  options: ConversionOptions,
): void {
  if (!options.watermarkEnabled) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const dateSuffix = options.watermarkIncludeDate
    ? ` — ${new Date().toLocaleDateString('fr-FR')}`
    : '';
  const text = `${options.watermarkText.trim() || 'COPIE CONFIDENTIELLE'}${dateSuffix}`;
  const { width, height } = canvas;

  ctx.save();
  ctx.globalAlpha = Math.max(0.08, Math.min(0.6, options.watermarkOpacity));
  ctx.fillStyle = '#18181B';
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';

  if (options.watermarkStyle === 'diagonal') {
    const fontSize = Math.max(16, Math.round(Math.min(width, height) * 0.055));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(1, fontSize * 0.06);
    ctx.translate(width / 2, height / 2);
    ctx.rotate((-32 * Math.PI) / 180);
    ctx.strokeText(text, 0, 0);
    ctx.fillText(text, 0, 0);
  } else {
    const fontSize = Math.max(12, Math.round(Math.min(width, height) * 0.028));
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(0.75, fontSize * 0.05);

    const textW = ctx.measureText(text).width;
    const stepX = Math.max(180, textW + fontSize * 3);
    const stepY = Math.max(95, fontSize * 4.5);

    ctx.translate(width / 2, height / 2);
    ctx.rotate((-28 * Math.PI) / 180);
    const diag = Math.hypot(width, height);
    let row = 0;
    for (let y = -diag * 0.65; y <= diag * 0.65; y += stepY) {
      const shift = row % 2 === 0 ? 0 : stepX / 2;
      for (let x = -diag * 0.65 + shift; x <= diag * 0.65; x += stepX) {
        ctx.strokeText(text, x, y);
        ctx.fillText(text, x, y);
      }
      row += 1;
    }
  }
  ctx.restore();
}

function applySubtleUnsharpMask(canvas: HTMLCanvasElement, amount = 0.28): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const { width, height } = canvas;
  if (width * height > 24_000_000) return;

  const imgData = ctx.getImageData(0, 0, width, height);
  const src = new Uint8ClampedArray(imgData.data);
  const dst = imgData.data;

  const center = 1 + 4 * amount;
  const side = -amount;

  for (let y = 1; y < height - 1; y += 1) {
    const row = y * width;
    for (let x = 1; x < width - 1; x += 1) {
      const idx = (row + x) * 4;
      const top = idx - width * 4;
      const bot = idx + width * 4;
      const left = idx - 4;
      const right = idx + 4;

      for (let c = 0; c < 3; c += 1) {
        const val =
          src[idx + c] * center +
          (src[top + c] + src[bot + c] + src[left + c] + src[right + c]) * side;
        dst[idx + c] = val < 0 ? 0 : val > 255 ? 255 : val;
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function renderCroppedImageToCanvas(
  img: HTMLImageElement,
  crop: { sx: number; sy: number; sw: number; sh: number },
  targetW: number,
  targetH: number,
  bgColor: string | null,
  sharpen: boolean,
  watermarkOptions?: ConversionOptions,
): HTMLCanvasElement {
  let currentSource: CanvasImageSource = img;
  let sx = crop.sx;
  let sy = crop.sy;
  let sw = crop.sw;
  let sh = crop.sh;

  // Multi-step progressive upscale when enlarging > 2x
  if (targetW > sw * 2.1) {
    const midCanvas = document.createElement('canvas');
    midCanvas.width = Math.round((sw + targetW) / 2);
    midCanvas.height = Math.round((sh + targetH) / 2);
    const midCtx = midCanvas.getContext('2d');
    if (midCtx) {
      midCtx.imageSmoothingEnabled = true;
      midCtx.imageSmoothingQuality = 'high';
      midCtx.drawImage(img, sx, sy, sw, sh, 0, 0, midCanvas.width, midCanvas.height);
      currentSource = midCanvas;
      sx = 0;
      sy = 0;
      sw = midCanvas.width;
      sh = midCanvas.height;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(targetW));
  canvas.height = Math.max(1, Math.round(targetH));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte graphique 2D indisponible.');

  if (bgColor) {
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(currentSource, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);

  if (sharpen && targetW > crop.sw * 1.05) {
    applySubtleUnsharpMask(canvas, 0.28);
  }

  if (watermarkOptions?.watermarkEnabled) {
    drawSecurityWatermarkOnCanvas(canvas, watermarkOptions);
  }

  return canvas;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (!b) reject(new Error(`Impossible d’encoder vers ${mime}.`));
        else resolve(b);
      },
      mime,
      quality,
    );
  });
}

async function renderSquareIconPng(img: HTMLImageElement, size: number): Promise<Blob> {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Contexte graphique indisponible.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const iw = img.naturalWidth || img.width || 1;
  const ih = img.naturalHeight || img.height || 1;
  const ratio = Math.min(size / iw, size / ih);
  const dw = iw * ratio;
  const dh = ih * ratio;
  ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
  return await canvasToBlob(c, 'image/png');
}

async function buildMultiSizeIcoBlob(img: HTMLImageElement): Promise<Blob> {
  const sizes = [16, 32, 48, 64];
  const pngBuffers: Array<{ size: number; bytes: Uint8Array }> = [];

  for (const s of sizes) {
    const pngBlob = await renderSquareIconPng(img, s);
    pngBuffers.push({ size: s, bytes: new Uint8Array(await pngBlob.arrayBuffer()) });
  }

  const headerSize = 6 + pngBuffers.length * 16;
  const totalBytes = headerSize + pngBuffers.reduce((acc, p) => acc + p.bytes.length, 0);
  const out = new Uint8Array(totalBytes);
  const view = new DataView(out.buffer);

  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, pngBuffers.length, true);

  let dataOffset = headerSize;
  pngBuffers.forEach((entry, idx) => {
    const dirOff = 6 + idx * 16;
    out[dirOff] = entry.size >= 256 ? 0 : entry.size;
    out[dirOff + 1] = entry.size >= 256 ? 0 : entry.size;
    out[dirOff + 2] = 0;
    out[dirOff + 3] = 0;
    view.setUint16(dirOff + 4, 1, true);
    view.setUint16(dirOff + 6, 32, true);
    view.setUint32(dirOff + 8, entry.bytes.length, true);
    view.setUint32(dirOff + 12, dataOffset, true);
    out.set(entry.bytes, dataOffset);
    dataOffset += entry.bytes.length;
  });

  return new Blob([out], { type: 'image/x-icon' });
}

async function buildAppIconPackZip(img: HTMLImageElement): Promise<Blob> {
  const zip = new JSZip();
  const icoBlob = await buildMultiSizeIcoBlob(img);
  zip.file('favicon.ico', icoBlob);

  const specs: Array<{ size: number; name: string }> = [
    { size: 16, name: 'favicon-16x16.png' },
    { size: 32, name: 'favicon-32x32.png' },
    { size: 48, name: 'icon-48x48.png' },
    { size: 64, name: 'icon-64x64.png' },
    { size: 180, name: 'apple-touch-icon-180x180.png' },
    { size: 192, name: 'android-chrome-192x192.png' },
    { size: 512, name: 'android-chrome-512x512.png' },
  ];

  for (const spec of specs) {
    const pngBlob = await renderSquareIconPng(img, spec.size);
    zip.file(spec.name, pngBlob);
  }
  return await zip.generateAsync({ type: 'blob' });
}

// Extract all frames of an animated GIF via browser ImageDecoder API (with graceful fallback)
async function extractGifFramesToZip(
  file: File,
  onProgress: (pct: number, label: string) => void,
): Promise<{ zipBlob: Blob; frameCount: number; firstPreviewUrl?: string }> {
  const zip = new JSZip();
  const baseStem = file.name.replace(/\.gif$/i, '');
  let firstPreviewUrl: string | undefined;

  const AnyImageDecoder = (
    window as unknown as {
      ImageDecoder?: new (init: { data: BufferSource; type: string }) => {
        tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } };
        decode: (opts: { frameIndex: number }) => Promise<{ image: VideoFrame }>;
        close: () => void;
      };
    }
  ).ImageDecoder;

  if (AnyImageDecoder) {
    const buf = await file.arrayBuffer();
    const decoder = new AnyImageDecoder({ data: buf, type: 'image/gif' });
    try {
      await decoder.tracks.ready;
      const frameCount = Math.max(1, decoder.tracks.selectedTrack?.frameCount ?? 1);
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Contexte graphique indisponible.');

      for (let i = 0; i < frameCount; i += 1) {
        onProgress(
          Math.round(((i + 1) / frameCount) * 85),
          `Extraction image ${i + 1}/${frameCount}…`,
        );
        const { image } = await decoder.decode({ frameIndex: i });
        canvas.width = image.displayWidth || image.codedWidth;
        canvas.height = image.displayHeight || image.codedHeight;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, 0, 0);
        image.close();

        const pngBlob = await canvasToBlob(canvas, 'image/png');
        if (i === 0) firstPreviewUrl = URL.createObjectURL(pngBlob);
        const pad = String(i + 1).padStart(3, '0');
        zip.file(`${baseStem}-frame-${pad}.png`, pngBlob);
        if (i % 6 === 0) await yieldToUi();
      }

      onProgress(94, 'Création de l’archive ZIP…');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      return { zipBlob, frameCount, firstPreviewUrl };
    } finally {
      decoder.close();
    }
  }

  // Fallback for browsers without ImageDecoder: export visible frame
  const img = await loadImageElement(file, 'gif');
  const c = document.createElement('canvas');
  c.width = img.naturalWidth || 1;
  c.height = img.naturalHeight || 1;
  c.getContext('2d')?.drawImage(img, 0, 0);
  const pngBlob = await canvasToBlob(c, 'image/png');
  zip.file(`${baseStem}-frame-001.png`, pngBlob);
  return {
    zipBlob: await zip.generateAsync({ type: 'blob' }),
    frameCount: 1,
    firstPreviewUrl: URL.createObjectURL(pngBlob),
  };
}

export async function mergeImagesToAnimatedGif(
  files: File[],
  opts: { fps: number; width: number },
  onProgress?: (pct: number, label: string) => void,
): Promise<Blob> {
  if (files.length < 2) throw new Error('Sélectionnez au moins 2 images pour créer un GIF.');

  const gif = GIFEncoder();
  const delayMs = Math.max(40, Math.round(1000 / Math.max(1, opts.fps)));
  let targetW = opts.width;
  let targetH = opts.width;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Contexte graphique indisponible.');

  for (let i = 0; i < files.length; i += 1) {
    onProgress?.(Math.round(((i + 1) / files.length) * 90), `Image ${i + 1}/${files.length}…`);
    const img = await loadImageElement(files[i]);
    const iw = img.naturalWidth || img.width || 1;
    const ih = img.naturalHeight || img.height || 1;

    if (i === 0) {
      targetW = Math.min(opts.width, iw);
      targetH = Math.max(16, Math.round((ih / iw) * targetW));
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);

    // Center-cover fit every frame into the uniform GIF dimensions
    const scale = Math.max(targetW / iw, targetH / ih);
    const dw = iw * scale;
    const dh = ih * scale;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);

    const { data } = ctx.getImageData(0, 0, targetW, targetH);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, targetW, targetH, {
      palette,
      delay: delayMs,
      repeat: i === 0 ? 0 : undefined,
    });
    await yieldToUi();
  }

  gif.finish();
  return new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
}

async function convertImageItem(
  item: QueueItem,
  options: ConversionOptions,
  filename: string,
  onProgress: (pct: number, label: string) => void,
): Promise<ConvertedOutput> {
  const target = item.targetFormat;

  if (target === 'gif-frames') {
    const { zipBlob, frameCount, firstPreviewUrl } = await extractGifFramesToZip(
      item.file,
      onProgress,
    );
    return {
      blob: zipBlob,
      filename,
      size: zipBlob.size,
      mimeType: 'application/zip',
      previewUrl: firstPreviewUrl,
      strippedCount: 0,
      notes: `${frameCount} image${frameCount > 1 ? 's' : ''} extraite${frameCount > 1 ? 's' : ''} du GIF`,
    };
  }

  onProgress(
    15,
    item.detectedExt === 'heic' ? 'Décodage photo HEIC iPhone…' : 'Décodage de l’image…',
  );
  const img = await loadImageElement(item.file, item.detectedExt);
  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;

  if (target === 'ico') {
    onProgress(55, 'Génération des 4 tailles d’icône (16, 32, 48, 64 px)…');
    const icoBlob = await buildMultiSizeIcoBlob(img);
    return {
      blob: icoBlob,
      filename,
      size: icoBlob.size,
      mimeType: 'image/x-icon',
      previewUrl: item.previewUrl,
      dimensions: { width: 64, height: 64 },
      strippedCount: item.metadata.entries.length,
      notes: 'Favicon ICO multi-résolutions (16/32/48/64 px)',
    };
  }

  if (target === 'icon-pack') {
    onProgress(55, 'Génération du pack d’icônes Web, iOS & Android…');
    const packBlob = await buildAppIconPackZip(img);
    return {
      blob: packBlob,
      filename,
      size: packBlob.size,
      mimeType: 'application/zip',
      previewUrl: item.previewUrl,
      strippedCount: item.metadata.entries.length,
      notes: '8 fichiers : favicon.ico + PNG 16 à 512 px',
    };
  }

  // Apply geometric aspect crop if requested
  const crop = computeAspectCropRect(srcW, srcH, options.aspectCrop);
  let targetW = crop.sw;
  let targetH = crop.sh;
  const maxSafeEdge = 6400;

  if (options.scaleMode === 'upscale') {
    const desiredW = Math.round(crop.sw * options.upscaleFactor);
    const desiredH = Math.round(crop.sh * options.upscaleFactor);
    const clampRatio = Math.min(1, maxSafeEdge / Math.max(desiredW, desiredH));
    targetW = Math.max(1, Math.round(desiredW * clampRatio));
    targetH = Math.max(1, Math.round(desiredH * clampRatio));
  } else if (options.scaleMode === 'max-dim' && options.maxDimension && options.maxDimension > 0) {
    const maxEdge = Math.max(crop.sw, crop.sh);
    if (maxEdge > options.maxDimension) {
      const ratio = options.maxDimension / maxEdge;
      targetW = Math.max(1, Math.round(crop.sw * ratio));
      targetH = Math.max(1, Math.round(crop.sh * ratio));
    }
  }

  if (target === 'svg') {
    onProgress(50, `Vectorisation SVG (${options.svgColors} teintes)…`);
    const baseCanvas = renderCroppedImageToCanvas(img, crop, crop.sw, crop.sh, null, false);
    const vec = vectorizeCanvasToSvg(baseCanvas, {
      colorCount: options.svgColors,
      maxWidth: 200,
      removeWhiteBg: options.svgRemoveWhiteBg,
    });
    const svgBlob = new Blob([vec.svg], { type: 'image/svg+xml;charset=utf-8' });
    return {
      blob: svgBlob,
      filename,
      size: svgBlob.size,
      mimeType: 'image/svg+xml',
      previewUrl: URL.createObjectURL(svgBlob),
      textPreview: vec.svg.slice(0, 1200),
      dimensions: { width: crop.sw, height: crop.sh },
      strippedCount: item.metadata.entries.length,
      notes: `${vec.pathCount} calque${vec.pathCount > 1 ? 's' : ''} vectoriel${vec.pathCount > 1 ? 's' : ''}`,
    };
  }

  if (target === 'pdf') {
    onProgress(45, 'Mise en page PDF…');
    const canvas = renderCroppedImageToCanvas(
      img,
      crop,
      targetW,
      targetH,
      '#FFFFFF',
      options.sharpenOnUpscale,
      options,
    );
    const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', Math.max(0.5, options.quality));
    const pdfDoc = await PDFDocument.create();
    const embedded = await pdfDoc.embedJpg(await jpgBlob.arrayBuffer());
    const fitWidth = 595.28;
    const fitHeight = (targetH / Math.max(1, targetW)) * fitWidth;
    const page = pdfDoc.addPage([fitWidth, fitHeight]);
    page.drawImage(embedded, { x: 0, y: 0, width: fitWidth, height: fitHeight });
    const bytes = await pdfDoc.save();
    const pdfBlob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
    return {
      blob: pdfBlob,
      filename,
      size: pdfBlob.size,
      mimeType: 'application/pdf',
      previewUrl: canvas.toDataURL('image/webp', 0.8),
      dimensions: { width: targetW, height: targetH },
      strippedCount: item.metadata.entries.length,
      notes: options.watermarkEnabled ? 'PDF filigrané sans métadonnées' : 'Page PDF sans métadonnées',
    };
  }

  const mime =
    target === 'jpeg' ? 'image/jpeg' : target === 'png' ? 'image/png' : 'image/webp';
  const bgColor = target === 'jpeg' ? options.jpegBackground : null;

  onProgress(
    40,
    options.scaleMode === 'upscale'
      ? `Agrandissement ×${options.upscaleFactor}…`
      : 'Traitement des pixels…',
  );
  let canvas = renderCroppedImageToCanvas(
    img,
    crop,
    targetW,
    targetH,
    bgColor,
    options.sharpenOnUpscale,
    options,
  );
  let outBlob: Blob;
  let notes = '';

  if (options.targetSizeKb && options.targetSizeKb > 0) {
    const targetBytes = options.targetSizeKb * 1024;
    onProgress(60, `Compression vers < ${options.targetSizeKb} Ko…`);

    if (mime === 'image/png') {
      outBlob = await canvasToBlob(canvas, 'image/png');
      let scale = 0.85;
      while (outBlob.size > targetBytes && scale > 0.25) {
        const nextW = Math.max(64, Math.round(targetW * scale));
        const nextH = Math.max(64, Math.round(targetH * scale));
        canvas = renderCroppedImageToCanvas(img, crop, nextW, nextH, null, false, options);
        outBlob = await canvasToBlob(canvas, 'image/png');
        scale -= 0.12;
      }
      targetW = canvas.width;
      targetH = canvas.height;
    } else {
      let lo = 0.22;
      let hi = 0.96;
      let bestBlob = await canvasToBlob(canvas, mime, options.quality);
      if (bestBlob.size > targetBytes) {
        for (let iter = 0; iter < 6; iter += 1) {
          const mid = (lo + hi) / 2;
          const probe = await canvasToBlob(canvas, mime, mid);
          if (probe.size <= targetBytes) {
            bestBlob = probe;
            lo = mid;
          } else {
            hi = mid;
            if (iter === 5 && bestBlob.size > targetBytes) bestBlob = probe;
          }
        }
        let downScale = 0.82;
        while (bestBlob.size > targetBytes && downScale >= 0.35) {
          const nextW = Math.max(120, Math.round(targetW * downScale));
          const nextH = Math.max(120, Math.round(targetH * downScale));
          canvas = renderCroppedImageToCanvas(img, crop, nextW, nextH, bgColor, false, options);
          bestBlob = await canvasToBlob(canvas, mime, 0.72);
          downScale -= 0.14;
        }
        targetW = canvas.width;
        targetH = canvas.height;
      }
      outBlob = bestBlob;
      notes =
        outBlob.size <= targetBytes
          ? `Cible < ${options.targetSizeKb} Ko atteinte`
          : `Compression maximale (${Math.round(outBlob.size / 1024)} Ko)`;
    }
  } else {
    onProgress(75, 'Encodage du fichier final…');
    outBlob = await canvasToBlob(
      canvas,
      mime,
      mime === 'image/png' ? undefined : options.quality,
    );
  }

  const extraTags: string[] = [];
  if (notes) extraTags.push(notes);
  if (options.aspectCrop !== 'none') extraTags.push(`Cadrage ${options.aspectCrop}`);
  if (options.watermarkEnabled) extraTags.push('Filigrané');
  if (options.scaleMode === 'upscale') extraTags.push(`${targetW} × ${targetH} px`);

  return {
    blob: outBlob,
    filename,
    size: outBlob.size,
    mimeType: mime,
    previewUrl: URL.createObjectURL(outBlob),
    dimensions: { width: targetW, height: targetH },
    strippedCount: options.stripMetadata ? item.metadata.entries.length : 0,
    notes: extraTags.join(' · ') || undefined,
  };
}

// ---------------------------------------------------------------------------
// PDF Engine (Compress, Strip Metadata, Watermark, PDF -> Images / Text, Mixed Bundle)
// ---------------------------------------------------------------------------

async function applyVectorWatermarkToPdfDoc(
  pdfDoc: PDFDocument,
  options: ConversionOptions,
): Promise<void> {
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const dateSuffix = options.watermarkIncludeDate
    ? ` - ${new Date().toLocaleDateString('fr-FR')}`
    : '';
  const safeText = sanitizePdfWinAnsi(
    `${options.watermarkText.trim() || 'COPIE CONFIDENTIELLE'}${dateSuffix}`,
  );
  const opacity = Math.max(0.08, Math.min(0.55, options.watermarkOpacity));
  const pages = pdfDoc.getPages();

  for (const page of pages) {
    const { width, height } = page.getSize();
    if (options.watermarkStyle === 'diagonal') {
      const size = Math.max(14, Math.min(36, Math.floor(width / 17)));
      const textWidth = boldFont.widthOfTextAtSize(safeText, size);
      const rad = (34 * Math.PI) / 180;
      const x = (width - textWidth * Math.cos(rad)) / 2;
      const y = (height - textWidth * Math.sin(rad)) / 2;
      page.drawText(safeText, {
        x,
        y,
        size,
        font: boldFont,
        color: rgb(0.14, 0.16, 0.16),
        opacity,
        rotate: degrees(34),
      });
    } else {
      const size = Math.max(9, Math.min(16, Math.floor(width / 38)));
      const textWidth = boldFont.widthOfTextAtSize(safeText, size);
      const stepX = Math.max(175, textWidth + 54);
      const stepY = 122;
      let row = 0;
      for (let y = -height * 0.15; y < height * 1.15; y += stepY) {
        const shift = row % 2 === 0 ? 0 : stepX / 2;
        for (let x = -width * 0.35 + shift; x < width * 1.15; x += stepX) {
          page.drawText(safeText, {
            x,
            y,
            size,
            font: boldFont,
            color: rgb(0.14, 0.16, 0.16),
            opacity,
            rotate: degrees(30),
          });
        }
        row += 1;
      }
    }
  }
}

export async function renderPdfFirstPageThumb(file: File): Promise<{ previewUrl?: string; pageCount: number }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const task = pdfjsLib.getDocument({ data: bytes });
  const pdf = await task.promise;
  try {
    const page = await pdf.getPage(1);
    const baseVp = page.getViewport({ scale: 1 });
    const scale = 220 / Math.max(baseVp.width, 1);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      return { previewUrl: canvas.toDataURL('image/webp', 0.8), pageCount: pdf.numPages };
    }
    return { pageCount: pdf.numPages };
  } finally {
    await task.destroy();
  }
}

async function compressPdfBytes(
  sourceBlob: Blob,
  dpi: number,
  quality: number,
  targetKb: number | null,
  watermarkOptions?: ConversionOptions,
  onProgress?: (pct: number, label: string) => void,
): Promise<{ blob: Blob; firstPreview?: string; pageCount: number }> {
  const bytes = new Uint8Array(await sourceBlob.arrayBuffer());
  const task = pdfjsLib.getDocument({ data: bytes });
  const pdf = await task.promise;
  const totalPages = pdf.numPages;

  const renderPass = async (passDpi: number, passQ: number, label: string) => {
    const outDoc = await PDFDocument.create();
    const scale = passDpi / 72;
    let firstPreview: string | undefined;

    for (let p = 1; p <= totalPages; p += 1) {
      onProgress?.(Math.round((p / totalPages) * 85), `${label} · page ${p}/${totalPages}…`);
      const page = await pdf.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const renderVp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: renderVp }).promise;

      if (watermarkOptions?.watermarkEnabled) {
        drawSecurityWatermarkOnCanvas(canvas, watermarkOptions);
      }

      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', passQ);
      if (p === 1) firstPreview = URL.createObjectURL(jpgBlob);
      const embedded = await outDoc.embedJpg(await jpgBlob.arrayBuffer());
      const newPage = outDoc.addPage([baseVp.width, baseVp.height]);
      newPage.drawImage(embedded, { x: 0, y: 0, width: baseVp.width, height: baseVp.height });
      await yieldToUi();
    }

    const outBytes = await outDoc.save({ useObjectStreams: true });
    return { blob: new Blob([outBytes as BlobPart], { type: 'application/pdf' }), firstPreview };
  };

  try {
    let result = await renderPass(dpi, quality, 'Compression PDF');
    if (targetKb && result.blob.size > targetKb * 1024) {
      const ratio = (targetKb * 1024) / result.blob.size;
      const retryDpi = ratio < 0.45 ? 88 : 112;
      const retryQ = Math.max(0.36, Math.min(0.62, quality * Math.sqrt(ratio)));
      if (result.firstPreview) URL.revokeObjectURL(result.firstPreview);
      result = await renderPass(retryDpi, retryQ, `Ajustement < ${targetKb} Ko`);
    }
    return { ...result, pageCount: totalPages };
  } finally {
    await task.destroy();
  }
}

export interface MixedPdfBundleOptions {
  compressUnder2Mb: boolean;
  applyWatermark: boolean;
  watermarkOptions: ConversionOptions;
  stripMetadata: boolean;
}

export async function assembleMixedPdfBundle(
  items: Array<{ file: File; category: 'pdf' | 'image'; detectedExt?: string }>,
  bundleOpts: MixedPdfBundleOptions,
  onProgress?: (pct: number, label: string) => void,
): Promise<{ blob: Blob; pageCount: number }> {
  const merged = await PDFDocument.create();

  for (let i = 0; i < items.length; i += 1) {
    const entry = items[i];
    onProgress?.(
      Math.round(((i + 1) / items.length) * 55),
      `Ajout de ${entry.file.name} (${i + 1}/${items.length})…`,
    );

    if (entry.category === 'pdf') {
      const src = await PDFDocument.load(await entry.file.arrayBuffer(), { ignoreEncryption: true });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach((p) => merged.addPage(p));
    } else {
      const img = await loadImageElement(entry.file, entry.detectedExt);
      const w = img.naturalWidth || img.width || 1;
      const h = img.naturalHeight || img.height || 1;
      const maxEdge = 2000;
      const ratio = Math.min(1, maxEdge / Math.max(w, h));
      const canvas = renderCroppedImageToCanvas(
        img,
        { sx: 0, sy: 0, sw: w, sh: h },
        Math.round(w * ratio),
        Math.round(h * ratio),
        '#FFFFFF',
        false,
      );
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
      const embedded = await merged.embedJpg(await jpgBlob.arrayBuffer());
      const pageW = 595.28;
      const pageH = (canvas.height / Math.max(1, canvas.width)) * pageW;
      const page = merged.addPage([pageW, pageH]);
      page.drawImage(embedded, { x: 0, y: 0, width: pageW, height: pageH });
    }
    await yieldToUi();
  }

  if (bundleOpts.stripMetadata) {
    merged.setTitle('');
    merged.setAuthor('');
    merged.setSubject('');
    merged.setKeywords([]);
    merged.setCreator('');
    merged.setProducer('');
  }

  if (bundleOpts.applyWatermark && !bundleOpts.compressUnder2Mb) {
    await applyVectorWatermarkToPdfDoc(merged, {
      ...bundleOpts.watermarkOptions,
      watermarkEnabled: true,
    });
  }

  const mergedBytes = await merged.save({ useObjectStreams: true });
  let finalBlob = new Blob([mergedBytes as BlobPart], { type: 'application/pdf' });
  const pageCount = merged.getPageCount();

  if (bundleOpts.compressUnder2Mb && (finalBlob.size > 1900 * 1024 || bundleOpts.applyWatermark)) {
    const compressed = await compressPdfBytes(
      finalBlob,
      132,
      0.66,
      1900,
      bundleOpts.applyWatermark
        ? { ...bundleOpts.watermarkOptions, watermarkEnabled: true }
        : undefined,
      (pct, label) => onProgress?.(55 + Math.round(pct * 0.45), label),
    );
    finalBlob = compressed.blob;
    if (compressed.firstPreview) URL.revokeObjectURL(compressed.firstPreview);
  }

  return { blob: finalBlob, pageCount };
}

async function convertPdfItem(
  item: QueueItem,
  options: ConversionOptions,
  filename: string,
  onProgress: (pct: number, label: string) => void,
): Promise<{ output: ConvertedOutput; warning?: string }> {
  const target = item.targetFormat;

  if (target === 'pdf-strip' || target === 'pdf-watermark') {
    onProgress(
      35,
      target === 'pdf-watermark'
        ? 'Application du filigrane vectoriel…'
        : 'Suppression des métadonnées PDF…',
    );
    const doc = await PDFDocument.load(await item.file.arrayBuffer(), { ignoreEncryption: true });
    if (options.stripMetadata || target === 'pdf-strip') {
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setCreator('');
      doc.setProducer('');
    }
    if (target === 'pdf-watermark' || options.watermarkEnabled) {
      await applyVectorWatermarkToPdfDoc(doc, { ...options, watermarkEnabled: true });
    }
    const outBytes = await doc.save({ useObjectStreams: true });
    const blob = new Blob([outBytes as BlobPart], { type: 'application/pdf' });
    return {
      output: {
        blob,
        filename,
        size: blob.size,
        mimeType: 'application/pdf',
        previewUrl: item.previewUrl,
        strippedCount: options.stripMetadata ? item.metadata.entries.length : 0,
        notes:
          target === 'pdf-watermark'
            ? 'Filigrane de sécurité appliqué sur toutes les pages'
            : 'Métadonnées supprimées sans perte vectorielle',
      },
    };
  }

  if (target === 'pdf-compress') {
    const res = await compressPdfBytes(
      item.file,
      options.pdfDpi,
      options.pdfQuality,
      options.pdfTargetKb,
      options.watermarkEnabled ? options : undefined,
      onProgress,
    );
    return {
      output: {
        blob: res.blob,
        filename,
        size: res.blob.size,
        mimeType: 'application/pdf',
        previewUrl: res.firstPreview,
        strippedCount: options.stripMetadata ? item.metadata.entries.length : 0,
        notes: `${res.pageCount} page${res.pageCount > 1 ? 's' : ''} · ${options.pdfDpi} DPI${
          options.watermarkEnabled ? ' · Filigrané' : ''
        }`,
      },
    };
  }

  const bytes = new Uint8Array(await item.file.arrayBuffer());
  const task = pdfjsLib.getDocument({ data: bytes });
  const pdf = await task.promise;
  const totalPages = pdf.numPages;

  try {
    if (target === 'pdf-text' || target === 'pdf-markdown') {
      const isMd = target === 'pdf-markdown';
      const chunks: string[] = [];
      let totalChars = 0;

      for (let p = 1; p <= totalPages; p += 1) {
        onProgress(Math.round((p / totalPages) * 85), `Extraction texte · page ${p}/${totalPages}…`);
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();

        let lastY: number | null = null;
        let pageText = '';
        for (const rawItem of content.items) {
          if (!('str' in rawItem)) continue;
          const str = rawItem.str;
          const transform = rawItem.transform;
          const y = Array.isArray(transform) ? transform[5] : null;
          if (lastY !== null && y !== null && Math.abs(y - lastY) > 6) {
            pageText += '\n';
          } else if (
            pageText &&
            !pageText.endsWith(' ') &&
            !pageText.endsWith('\n') &&
            str &&
            !str.startsWith(' ')
          ) {
            pageText += ' ';
          }
          pageText += str;
          if (y !== null) lastY = y;
        }

        const cleaned = pageText
          .replace(/[ \t]+\n/g, '\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim();
        totalChars += cleaned.length;

        chunks.push(
          isMd
            ? `## Page ${p}\n\n${cleaned || '_Aucun texte sélectionnable sur cette page._'}`
            : totalPages > 1
              ? `--- Page ${p} ---\n${cleaned}`
              : cleaned,
        );
        await yieldToUi();
      }

      const stem = item.originalName.replace(/\.pdf$/i, '');
      const finalText = isMd
        ? `# ${stem}\n\n${chunks.join('\n\n---\n\n')}\n`
        : `${chunks.join('\n\n')}\n`;

      const mimeType = isMd ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8';
      const blob = new Blob([finalText], { type: mimeType });
      const warning =
        totalChars < 24
          ? 'Ce PDF semble être un document scanné (image sans couche de texte). L’extraction native ne lit que le texte numérique.'
          : undefined;

      return {
        output: {
          blob,
          filename,
          size: blob.size,
          mimeType,
          textPreview: finalText.slice(0, 1200),
          strippedCount: 0,
          notes: `${totalPages} page${totalPages > 1 ? 's' : ''} · ${totalChars} caractères extraits`,
        },
        warning,
      };
    }

    // PDF -> Images ZIP
    const imgFormat =
      target === 'pdf-images-png' ? 'png' : target === 'pdf-images-jpeg' ? 'jpeg' : 'webp';
    const mime = `image/${imgFormat}`;
    const ext = imgFormat === 'jpeg' ? 'jpg' : imgFormat;
    const scale = options.pdfDpi / 72;
    const zip = new JSZip();
    const baseStem = item.originalName.replace(/\.pdf$/i, '');
    let firstPreviewUrl: string | undefined;

    for (let p = 1; p <= totalPages; p += 1) {
      onProgress(
        Math.round((p / totalPages) * 82),
        `Rendu page ${p}/${totalPages} en ${ext.toUpperCase()}…`,
      );
      const page = await pdf.getPage(p);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;

      if (options.watermarkEnabled) {
        drawSecurityWatermarkOnCanvas(canvas, options);
      }

      const pageBlob = await canvasToBlob(
        canvas,
        mime,
        imgFormat === 'png' ? undefined : options.quality,
      );
      if (p === 1) firstPreviewUrl = URL.createObjectURL(pageBlob);
      const pad = String(p).padStart(String(totalPages).length >= 2 ? String(totalPages).length : 2, '0');
      zip.file(`${baseStem}-page-${pad}.${ext}`, pageBlob);
      await yieldToUi();
    }

    onProgress(92, 'Création de l’archive ZIP…');
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    return {
      output: {
        blob: zipBlob,
        filename,
        size: zipBlob.size,
        mimeType: 'application/zip',
        previewUrl: firstPreviewUrl,
        strippedCount: item.metadata.entries.length,
        notes: `${totalPages} page${totalPages > 1 ? 's' : ''} en ${ext.toUpperCase()}`,
      },
    };
  } finally {
    await task.destroy();
  }
}

// ---------------------------------------------------------------------------
// Audio Engine (Offline MP3 via @breezystack/lamejs, WAV 16-bit PCM, WebM)
// ---------------------------------------------------------------------------

let sharedAudioCtx: AudioContext | null = null;
function getAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    sharedAudioCtx = new Ctor();
  }
  return sharedAudioCtx;
}

export async function probeAudioDuration(file: File): Promise<number | undefined> {
  try {
    const buf = await file.arrayBuffer();
    const decoded = await getAudioContext().decodeAudioData(buf.slice(0));
    return decoded.duration;
  } catch {
    return undefined;
  }
}

async function prepareAudioBuffer(
  source: AudioBuffer,
  options: ConversionOptions,
): Promise<AudioBuffer> {
  const targetChannels =
    options.audioChannels === 'mono' ? 1 : Math.min(2, Math.max(1, source.numberOfChannels));
  const targetRate =
    options.audioSampleRate === 'original' ? source.sampleRate : options.audioSampleRate;

  let working = source;

  if (targetChannels !== source.numberOfChannels || targetRate !== source.sampleRate) {
    const outLen = Math.max(1, Math.round(source.duration * targetRate));
    const offline = new OfflineAudioContext(targetChannels, outLen, targetRate);
    const srcNode = offline.createBufferSource();
    srcNode.buffer = source;
    srcNode.connect(offline.destination);
    srcNode.start(0);
    working = await offline.startRendering();
  }

  if (options.audioNormalize) {
    let peak = 0;
    for (let ch = 0; ch < working.numberOfChannels; ch += 1) {
      const data = working.getChannelData(ch);
      for (let i = 0; i < data.length; i += 1) {
        const a = Math.abs(data[i]);
        if (a > peak) peak = a;
      }
    }
    if (peak > 0.001) {
      const gain = 0.891 / peak;
      for (let ch = 0; ch < working.numberOfChannels; ch += 1) {
        const data = working.getChannelData(ch);
        for (let i = 0; i < data.length; i += 1) {
          data[i] = Math.max(-0.999, Math.min(0.999, data[i] * gain));
        }
      }
    }
  }

  return working;
}

function floatToInt16(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i += 1) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

async function encodeAudioBufferToMp3(
  buffer: AudioBuffer,
  kbps: number,
  onProgress: (pct: number, label: string) => void,
): Promise<Blob> {
  const channels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);

  const leftPcm = floatToInt16(buffer.getChannelData(0));
  const rightPcm = channels > 1 ? floatToInt16(buffer.getChannelData(1)) : undefined;

  const blockSize = 1152;
  const mp3Chunks: BlobPart[] = [];
  const totalSamples = leftPcm.length;

  for (let i = 0; i < totalSamples; i += blockSize) {
    const leftSlice = leftPcm.subarray(i, i + blockSize);
    const rightSlice = rightPcm ? rightPcm.subarray(i, i + blockSize) : undefined;
    const encoded = rightSlice
      ? encoder.encodeBuffer(leftSlice, rightSlice)
      : encoder.encodeBuffer(leftSlice);
    if (encoded.length > 0) mp3Chunks.push(new Uint8Array(encoded));

    if ((i / blockSize) % 120 === 0) {
      const pct = 25 + Math.round((i / Math.max(1, totalSamples)) * 70);
      onProgress(pct, `Encodage MP3 (${kbps} kbps)…`);
      await yieldToUi();
    }
  }

  const end = encoder.flush();
  if (end.length > 0) mp3Chunks.push(new Uint8Array(end));
  return new Blob(mp3Chunks, { type: 'audio/mpeg' });
}

function encodeAudioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = Math.min(2, Math.max(1, buffer.numberOfChannels));
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const blockAlign = numChannels * 2;
  const dataSize = numFrames * blockAlign;
  const arrayBuf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuf);

  const writeStr = (off: number, s: string) => {
    for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  const ch0 = buffer.getChannelData(0);
  const ch1 = numChannels > 1 ? buffer.getChannelData(1) : ch0;

  let offset = 44;
  for (let i = 0; i < numFrames; i += 1) {
    const s0 = Math.max(-1, Math.min(1, ch0[i]));
    view.setInt16(offset, s0 < 0 ? s0 * 0x8000 : s0 * 0x7fff, true);
    offset += 2;
    if (numChannels > 1) {
      const s1 = Math.max(-1, Math.min(1, ch1[i]));
      view.setInt16(offset, s1 < 0 ? s1 * 0x8000 : s1 * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuf], { type: 'audio/wav' });
}

async function encodeAudioBufferToWebm(
  buffer: AudioBuffer,
  kbps: number,
  onProgress: (pct: number, label: string) => void,
): Promise<Blob> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Encodage WebM non pris en charge sur ce navigateur. Choisissez MP3 ou WAV.');
  }
  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
    ? 'audio/webm;codecs=opus'
    : 'audio/webm';
  if (!MediaRecorder.isTypeSupported(mime)) {
    throw new Error('Codec Opus/WebM non disponible dans ce navigateur. Utilisez MP3.');
  }

  const ctx = getAudioContext();
  if (ctx.state === 'suspended') await ctx.resume();
  const dest = ctx.createMediaStreamDestination();
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(dest);

  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(dest.stream, {
    mimeType: mime,
    audioBitsPerSecond: kbps * 1000,
  });

  return await new Promise<Blob>((resolve, reject) => {
    const durationMs = Math.max(200, buffer.duration * 1000);
    const startTs = performance.now();
    const timer = window.setInterval(() => {
      const pct = 25 + Math.min(70, Math.round(((performance.now() - startTs) / durationMs) * 70));
      onProgress(pct, 'Encodage WebM / Opus…');
    }, 180);

    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => {
      window.clearInterval(timer);
      reject(new Error('Échec de l’encodage WebM.'));
    };
    recorder.onstop = () => {
      window.clearInterval(timer);
      resolve(new Blob(chunks, { type: 'audio/webm' }));
    };

    src.onended = () => {
      if (recorder.state !== 'inactive') recorder.stop();
    };

    recorder.start(250);
    src.start(0);
  });
}

async function convertAudioOrVideoAudio(
  file: File,
  target: 'mp3' | 'wav' | 'webm',
  options: ConversionOptions,
  filename: string,
  onProgress: (pct: number, label: string) => void,
): Promise<ConvertedOutput> {
  onProgress(12, 'Décodage de la piste audio…');
  let decoded: AudioBuffer;
  try {
    const rawBuf = await file.arrayBuffer();
    decoded = await getAudioContext().decodeAudioData(rawBuf.slice(0));
  } catch {
    throw new Error(
      'Aucune piste audio décodable détectée dans ce fichier (format vidéo ou codec non pris en charge par le navigateur).',
    );
  }

  onProgress(22, 'Préparation des canaux et fréquences…');
  const processed = await prepareAudioBuffer(decoded, options);
  const chLabel = processed.numberOfChannels === 1 ? 'Mono' : 'Stéréo';
  const srLabel = `${(processed.sampleRate / 1000).toFixed(1)} kHz`;

  if (target === 'mp3') {
    const blob = await encodeAudioBufferToMp3(processed, options.audioBitrateKbps, onProgress);
    return {
      blob,
      filename,
      size: blob.size,
      mimeType: 'audio/mpeg',
      strippedCount: 0,
      notes: `MP3 ${options.audioBitrateKbps} kbps · ${chLabel} · ${srLabel}`,
    };
  }

  if (target === 'webm') {
    const blob = await encodeAudioBufferToWebm(processed, options.audioBitrateKbps, onProgress);
    return {
      blob,
      filename,
      size: blob.size,
      mimeType: 'audio/webm',
      strippedCount: 0,
      notes: `WebM Opus ${options.audioBitrateKbps} kbps · ${chLabel}`,
    };
  }

  onProgress(70, 'Écriture WAV 16-bit PCM…');
  const wavBlob = encodeAudioBufferToWav(processed);
  return {
    blob: wavBlob,
    filename,
    size: wavBlob.size,
    mimeType: 'audio/wav',
    strippedCount: 0,
    notes: `WAV PCM 16-bit · ${chLabel} · ${srLabel}`,
  };
}

// ---------------------------------------------------------------------------
// Video Engine (Probe, Keyframes ZIP, Short Animated GIF, Audio Extraction)
// ---------------------------------------------------------------------------

async function loadVideoElement(file: File): Promise<{ video: HTMLVideoElement; url: string }> {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = url;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Format vidéo non lisible par ce navigateur.'));
    };
  });
  return { video, url };
}

function seekVideo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    const safeT = Math.max(0, Math.min(Math.max(0, (video.duration || 0.1) - 0.05), timeSec));
    const onSeeked = () => {
      video.removeEventListener('seeked', onSeeked);
      resolve();
    };
    video.addEventListener('seeked', onSeeked, { once: true });
    video.currentTime = safeT;
  });
}

export async function probeVideoMetadata(
  file: File,
): Promise<{ previewUrl?: string; durationSec?: number; dimensions?: { width: number; height: number } }> {
  try {
    const { video, url } = await loadVideoElement(file);
    try {
      const dur = Number.isFinite(video.duration) ? video.duration : undefined;
      const w = video.videoWidth || 0;
      const h = video.videoHeight || 0;
      await seekVideo(video, Math.min(1, (dur ?? 1) * 0.15));
      let previewUrl: string | undefined;
      if (w > 0 && h > 0) {
        const ratio = Math.min(1, 240 / Math.max(w, h));
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(w * ratio));
        c.height = Math.max(1, Math.round(h * ratio));
        c.getContext('2d')?.drawImage(video, 0, 0, c.width, c.height);
        previewUrl = c.toDataURL('image/webp', 0.8);
      }
      return {
        previewUrl,
        durationSec: dur,
        dimensions: w > 0 && h > 0 ? { width: w, height: h } : undefined,
      };
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return {};
  }
}

async function convertVideoItem(
  item: QueueItem,
  options: ConversionOptions,
  filename: string,
  onProgress: (pct: number, label: string) => void,
): Promise<ConvertedOutput> {
  const target = item.targetFormat;

  if (target === 'video-mp3') {
    return await convertAudioOrVideoAudio(item.file, 'mp3', options, filename, onProgress);
  }
  if (target === 'video-wav') {
    return await convertAudioOrVideoAudio(item.file, 'wav', options, filename, onProgress);
  }

  const { video, url } = await loadVideoElement(item.file);
  try {
    const dur = Math.max(0.2, video.duration || 1);
    const vw = video.videoWidth || 640;
    const vh = video.videoHeight || 360;

    if (target === 'video-frames') {
      const count: number = options.videoFrameCount || 12;
      const zip = new JSZip();
      const baseStem = item.originalName.replace(/\.[^.]+$/, '');
      const canvas = document.createElement('canvas');
      const maxEdge = 1600;
      const ratio = Math.min(1, maxEdge / Math.max(vw, vh));
      canvas.width = Math.max(1, Math.round(vw * ratio));
      canvas.height = Math.max(1, Math.round(vh * ratio));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Contexte graphique indisponible.');

      let firstPreview: string | undefined;
      for (let i = 0; i < count; i += 1) {
        const t = count <= 1 ? 0 : (i / (count - 1)) * Math.max(0.05, dur - 0.1);
        onProgress(Math.round(((i + 1) / count) * 84), `Capture ${i + 1}/${count}…`);
        await seekVideo(video, t);
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
        if (i === 0) firstPreview = URL.createObjectURL(jpgBlob);
        const pad = String(i + 1).padStart(2, '0');
        zip.file(`${baseStem}-capture-${pad}.jpg`, jpgBlob);
        await yieldToUi();
      }

      onProgress(94, 'Création du ZIP de captures…');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      return {
        blob: zipBlob,
        filename,
        size: zipBlob.size,
        mimeType: 'application/zip',
        previewUrl: firstPreview,
        strippedCount: 0,
        notes: `${count} captures HD (${canvas.width} × ${canvas.height} px)`,
      };
    }

    // video-gif: capture up to 6 seconds into an animated GIF
    const clipSec = Math.min(dur, 6);
    const fps = options.gifFps || 6;
    const totalFrames = Math.max(4, Math.min(48, Math.round(clipSec * fps)));
    const targetW = Math.min(options.gifWidth || 480, vw);
    const targetH = Math.max(16, Math.round((vh / vw) * targetW));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Contexte graphique indisponible.');

    const gif = GIFEncoder();
    const delayMs = Math.round(1000 / fps);

    for (let i = 0; i < totalFrames; i += 1) {
      const t = (i / Math.max(1, totalFrames - 1)) * Math.max(0.05, clipSec - 0.05);
      onProgress(Math.round(((i + 1) / totalFrames) * 90), `Encodage GIF (${i + 1}/${totalFrames})…`);
      await seekVideo(video, t);
      ctx.drawImage(video, 0, 0, targetW, targetH);
      const { data } = ctx.getImageData(0, 0, targetW, targetH);
      const palette = quantize(data, 256);
      const index = applyPalette(data, palette);
      gif.writeFrame(index, targetW, targetH, {
        palette,
        delay: delayMs,
        repeat: i === 0 ? 0 : undefined,
      });
      await yieldToUi();
    }

    gif.finish();
    const gifBlob = new Blob([gif.bytes() as BlobPart], { type: 'image/gif' });
    return {
      blob: gifBlob,
      filename,
      size: gifBlob.size,
      mimeType: 'image/gif',
      previewUrl: URL.createObjectURL(gifBlob),
      dimensions: { width: targetW, height: targetH },
      strippedCount: 0,
      notes: `GIF ${totalFrames} images · ${fps} i/s · ${clipSec.toFixed(1)} s`,
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

// ---------------------------------------------------------------------------
// Data & Text Engine (CSV/TSV/XLSX <-> JSON <-> MD/HTML + DOCX <-> MD/HTML/TXT)
// ---------------------------------------------------------------------------

function detectCsvDelimiter(text: string): string {
  const firstLine = text.split(/\r?\n/).find((l) => l.trim().length > 0) ?? '';
  const semi = (firstLine.match(/;/g) ?? []).length;
  const comma = (firstLine.match(/,/g) ?? []).length;
  const tab = (firstLine.match(/\t/g) ?? []).length;
  if (tab >= semi && tab >= comma && tab > 0) return '\t';
  return semi >= comma && semi > 0 ? ';' : ',';
}

function parseDelimitedText(text: string, delimiter?: string): string[][] {
  const sep = delimiter ?? detectCsvDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function escapeCsvCell(val: string, sep: string): string {
  if (val.includes(sep) || val.includes('"') || val.includes('\n')) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function parseStructuredData(raw: string, ext: string): { headers: string[]; rows: string[][] } {
  if (ext === 'json') {
    const parsed = JSON.parse(raw) as unknown;
    const arr = Array.isArray(parsed) ? parsed : [parsed];
    if (arr.length === 0) return { headers: ['valeur'], rows: [] };

    if (typeof arr[0] === 'object' && arr[0] !== null && !Array.isArray(arr[0])) {
      const keySet = new Set<string>();
      arr.forEach((item) => {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          Object.keys(item as Record<string, unknown>).forEach((k) => keySet.add(k));
        }
      });
      const headers = Array.from(keySet);
      const rows = arr.map((item) => {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return headers.map((h) => {
          const v = rec[h];
          if (v === null || v === undefined) return '';
          if (typeof v === 'object') return JSON.stringify(v);
          return String(v);
        });
      });
      return { headers, rows };
    }
    return {
      headers: ['valeur'],
      rows: arr.map((v) => [typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')]),
    };
  }

  const matrix = parseDelimitedText(raw, ext === 'tsv' ? '\t' : undefined);
  if (matrix.length === 0) return { headers: [], rows: [] };
  const headers = matrix[0];
  const rows = matrix.slice(1).map((r) => headers.map((_, idx) => r[idx] ?? ''));
  return { headers, rows };
}

function markdownToSimpleHtml(md: string, title: string): string {
  const lines = md.split(/\r?\n/);
  const htmlParts: string[] = [];
  let inList = false;

  const formatInline = (text: string) =>
    escapeHtml(text)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) {
        htmlParts.push('</ul>');
        inList = false;
      }
      continue;
    }
    if (line.startsWith('### ')) {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      htmlParts.push(`<h3>${formatInline(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      htmlParts.push(`<h2>${formatInline(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      htmlParts.push(`<h1>${formatInline(line.slice(2))}</h1>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) { htmlParts.push('<ul>'); inList = true; }
      htmlParts.push(`<li>${formatInline(line.replace(/^[-*]\s+/, ''))}</li>`);
    } else if (line === '---' || line === '***') {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      htmlParts.push('<hr />');
    } else {
      if (inList) { htmlParts.push('</ul>'); inList = false; }
      htmlParts.push(`<p>${formatInline(line)}</p>`);
    }
  }
  if (inList) htmlParts.push('</ul>');

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 72ch; margin: 3rem auto; padding: 0 1.25rem; line-height: 1.65; color: #1a1f1e; background: #fafaf8; }
    h1, h2, h3 { line-height: 1.25; margin-top: 1.6em; }
    code { background: #eceee9; padding: 0.12em 0.35em; border-radius: 4px; font-size: 0.9em; }
    hr { border: none; border-top: 1px solid #d9ddd7; margin: 2rem 0; }
  </style>
</head>
<body>
${htmlParts.join('\n')}
</body>
</html>`;
}

function htmlToMarkdown(html: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const walk = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
    if (node.nodeType !== Node.ELEMENT_NODE) return '';
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style') return '';
    const inner = Array.from(el.childNodes).map(walk).join('');
    switch (tag) {
      case 'h1': return `\n# ${inner.trim()}\n\n`;
      case 'h2': return `\n## ${inner.trim()}\n\n`;
      case 'h3': return `\n### ${inner.trim()}\n\n`;
      case 'p': return `${inner.trim()}\n\n`;
      case 'br': return '\n';
      case 'strong':
      case 'b': return `**${inner.trim()}**`;
      case 'em':
      case 'i': return `*${inner.trim()}*`;
      case 'code': return `\`${inner.trim()}\``;
      case 'li': return `- ${inner.trim()}\n`;
      case 'ul':
      case 'ol': return `\n${inner}\n`;
      case 'a': {
        const href = el.getAttribute('href') ?? '';
        return href ? `[${inner.trim()}](${href})` : inner;
      }
      case 'hr': return '\n---\n\n';
      default: return inner;
    }
  };
  return walk(doc.body)
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function toPlainText(raw: string, ext: string): string {
  if (ext === 'html') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(raw, 'text/html');
    doc.querySelectorAll('script, style').forEach((el) => el.remove());
    return (doc.body.textContent ?? '').replace(/\n{3,}/g, '\n\n').trim();
  }
  return raw
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .trim();
}

async function encodeFileToBase64(file: File): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier en Base64.'));
    reader.readAsDataURL(file);
  });
}

async function convertDataOrTextItem(
  item: QueueItem,
  options: ConversionOptions,
  filename: string,
  onProgress: (pct: number, label: string) => void,
): Promise<ConvertedOutput> {
  const target = item.targetFormat;

  if (target === 'base64') {
    onProgress(50, 'Encodage Data URL / Base64…');
    const b64 = await encodeFileToBase64(item.file);
    const blob = new Blob([b64], { type: 'text/plain;charset=utf-8' });
    return {
      blob,
      filename,
      size: blob.size,
      mimeType: 'text/plain;charset=utf-8',
      textPreview: b64.slice(0, 600),
      strippedCount: 0,
      notes: 'Chaîne Data URL Base64 prête à coller',
    };
  }

  // Office Word (.docx)
  if (item.detectedExt === 'docx') {
    onProgress(40, 'Lecture du document Word (.docx)…');
    const parsed = await parseDocxFile(item.file);
    let outText = parsed.markdown;
    let mime = 'text/markdown;charset=utf-8';
    if (target === 'html') {
      outText = parsed.html;
      mime = 'text/html;charset=utf-8';
    } else if (target === 'txt') {
      outText = parsed.plainText;
      mime = 'text/plain;charset=utf-8';
    }
    const blob = new Blob([outText], { type: mime });
    return {
      blob,
      filename,
      size: blob.size,
      mimeType: mime,
      textPreview: outText.slice(0, 1200),
      strippedCount: 0,
      notes: `Word → ${parsed.paragraphCount} paragraphe${parsed.paragraphCount > 1 ? 's' : ''}`,
    };
  }

  // Structured data conversions (including Excel .xlsx!)
  if (item.category === 'data') {
    let headers: string[] = [];
    let rows: string[][] = [];
    let sheetNote = '';

    if (item.detectedExt === 'xlsx') {
      onProgress(40, 'Lecture du classeur Excel (.xlsx)…');
      const parsed = await parseXlsxFile(item.file);
      headers = parsed.headers;
      rows = parsed.rows;
      sheetNote = `Feuille « ${parsed.sheetName} » · `;
    } else {
      onProgress(35, 'Lecture des données…');
      const raw = await item.file.text();
      const parsed = parseStructuredData(raw, item.detectedExt);
      headers = parsed.headers;
      rows = parsed.rows;
    }

    let outStr = '';
    let mime = 'text/plain;charset=utf-8';

    if (target === 'csv' || target === 'tsv') {
      const sep = target === 'tsv' ? '\t' : options.csvDelimiter;
      outStr = [headers, ...rows]
        .map((r) => r.map((c) => escapeCsvCell(c, sep)).join(sep))
        .join('\n');
      mime = target === 'tsv' ? 'text/tab-separated-values;charset=utf-8' : 'text/csv;charset=utf-8';
    } else if (target === 'json' || target === 'json-min') {
      const objects = rows.map((r) => {
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          obj[h || `col_${idx + 1}`] = r[idx] ?? '';
        });
        return obj;
      });
      outStr = JSON.stringify(objects, null, target === 'json' ? 2 : 0);
      mime = 'application/json;charset=utf-8';
    } else if (target === 'md-table') {
      const headerRow = `| ${headers.map((h) => h.replace(/\|/g, '\\|')).join(' | ')} |`;
      const sepRow = `| ${headers.map(() => '---').join(' | ')} |`;
      const bodyRows = rows.map(
        (r) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`,
      );
      outStr = [headerRow, sepRow, ...bodyRows].join('\n');
      mime = 'text/markdown;charset=utf-8';
    } else if (target === 'html-table') {
      const thead = `<thead><tr>${headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead>`;
      const tbody = `<tbody>${rows
        .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
        .join('')}</tbody>`;
      outStr = `<!doctype html><html lang="fr"><head><meta charset="utf-8" /><title>${escapeHtml(
        item.originalName,
      )}</title><style>body{font-family:system-ui,sans-serif;padding:2rem;color:#1a1f1e}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d5dad4;padding:.55rem .75rem;text-align:left;font-size:.9rem}th{background:#f2f4f0}</style></head><body><table>${thead}${tbody}</table></body></html>`;
      mime = 'text/html;charset=utf-8';
    }

    const blob = new Blob([outStr], { type: mime });
    return {
      blob,
      filename,
      size: blob.size,
      mimeType: mime,
      textPreview: outStr.slice(0, 1200),
      strippedCount: 0,
      notes: `${sheetNote}${rows.length} ligne${rows.length > 1 ? 's' : ''} · ${headers.length} colonne${headers.length > 1 ? 's' : ''}`,
    };
  }

  // Standard Text / Markdown / HTML conversions
  onProgress(35, 'Lecture du texte…');
  const raw = await item.file.text();
  let outText = raw;
  let mime = 'text/plain;charset=utf-8';
  const title = item.originalName.replace(/\.[^.]+$/, '');

  if (target === 'html') {
    outText = item.detectedExt === 'html' ? raw : markdownToSimpleHtml(raw, title);
    mime = 'text/html;charset=utf-8';
  } else if (target === 'md') {
    outText = item.detectedExt === 'html' ? htmlToMarkdown(raw) : raw;
    mime = 'text/markdown;charset=utf-8';
  } else {
    outText = toPlainText(raw, item.detectedExt);
    mime = 'text/plain;charset=utf-8';
  }

  const blob = new Blob([outText], { type: mime });
  return {
    blob,
    filename,
    size: blob.size,
    mimeType: mime,
    textPreview: outText.slice(0, 1200),
    strippedCount: 0,
    notes: `${outText.length} caractères`,
  };
}

// ---------------------------------------------------------------------------
// Unified Item Converter Dispatch
// ---------------------------------------------------------------------------

export async function convertQueueItem(
  item: QueueItem,
  options: ConversionOptions,
  rename: BatchRenameConfig,
  indexInBatch: number,
  onProgress: (pct: number, label: string) => void,
): Promise<{ output: ConvertedOutput; warning?: string }> {
  const filename = computeOutputFilename(item.originalName, item.targetFormat, rename, indexInBatch);

  if (item.category === 'image') {
    const output = await convertImageItem(item, options, filename, onProgress);
    return { output };
  }
  if (item.category === 'pdf') {
    return await convertPdfItem(item, options, filename, onProgress);
  }
  if (item.category === 'audio') {
    const audioTarget =
      item.targetFormat === 'wav' || item.targetFormat === 'webm' ? item.targetFormat : 'mp3';
    const output = await convertAudioOrVideoAudio(
      item.file,
      audioTarget,
      options,
      filename,
      onProgress,
    );
    return { output };
  }
  if (item.category === 'video') {
    const output = await convertVideoItem(item, options, filename, onProgress);
    return { output };
  }
  const output = await convertDataOrTextItem(item, options, filename, onProgress);
  return { output };
}

// ---------------------------------------------------------------------------
// ZIP Archive Toolkit (Inspect, Extract, Pack)
// ---------------------------------------------------------------------------

export interface ZipEntryInfo {
  path: string;
  name: string;
  isDir: boolean;
  uncompressedSize: number;
}

export async function inspectZipArchive(file: File): Promise<{
  zip: JSZip;
  entries: ZipEntryInfo[];
}> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const entries: ZipEntryInfo[] = [];

  zip.forEach((relativePath, entry) => {
    if (relativePath.startsWith('__MACOSX/') || relativePath.endsWith('.DS_Store')) return;
    const rawData = entry as unknown as { _data?: { uncompressedSize?: number } };
    const cleanName = relativePath.split('/').filter(Boolean).pop() ?? relativePath;
    entries.push({
      path: relativePath,
      name: cleanName,
      isDir: entry.dir,
      uncompressedSize: rawData._data?.uncompressedSize ?? 0,
    });
  });

  entries.sort((a, b) => Number(b.isDir) - Number(a.isDir) || a.path.localeCompare(b.path));
  return { zip, entries };
}

export async function extractZipEntryAsFile(zip: JSZip, path: string, name: string): Promise<File> {
  const entry = zip.file(path);
  if (!entry) throw new Error(`Fichier introuvable dans l’archive : ${name}`);
  const blob = await entry.async('blob');
  return new File([blob], name, { type: blob.type || 'application/octet-stream' });
}

export async function packFilesToZip(
  items: Array<{ filename: string; blob: Blob }>,
  compressionLevel: 1 | 6 | 9 = 6,
): Promise<Blob> {
  const zip = new JSZip();
  const usedNames = new Map<string, number>();

  for (const item of items) {
    let finalName = item.filename;
    const count = usedNames.get(finalName) ?? 0;
    if (count > 0) {
      const dot = finalName.lastIndexOf('.');
      finalName =
        dot > 0
          ? `${finalName.slice(0, dot)}-${count + 1}${finalName.slice(dot)}`
          : `${finalName}-${count + 1}`;
    }
    usedNames.set(item.filename, count + 1);
    zip.file(finalName, item.blob);
  }

  return await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: compressionLevel },
  });
}

// ---------------------------------------------------------------------------
// Demo Files Generator
// ---------------------------------------------------------------------------

export async function createDemoBatchFiles(): Promise<File[]> {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 840;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 1280, 840);
    grad.addColorStop(0, '#1B4D3E');
    grad.addColorStop(0.55, '#2B7A57');
    grad.addColorStop(1, '#DCE9E1');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1280, 840);

    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(940, 320, 260, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 54px system-ui, sans-serif';
    ctx.fillText('Échantillon Presse · Skouar', 88, 390);
    ctx.font = '400 28px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.fillText('Image 1280 × 840 px — compresser, cadrer, filigraner ou vectoriser', 88, 448);
  }
  const pngBlob = await canvasToBlob(canvas, 'image/png');
  const imgFile = new File([pngBlob], 'visuel-atelier-demo.png', { type: 'image/png' });

  const csvContent = [
    'Produit;Catégorie;Quantité;Prix_EUR',
    'Carnet lin A5;Papeterie;12;14,50',
    'Stylo plume fin;Écriture;8;28,00',
    'Encre vert pin;Écriture;15;11,90',
    'Chemise carton;Classement;25;3,40',
  ].join('\n');
  const csvFile = new File([csvContent], 'inventaire-boutique.csv', { type: 'text/csv' });

  const sr = 44100;
  const len = Math.floor(sr * 2.4);
  const ctxAudio = getAudioContext();
  const buf = ctxAudio.createBuffer(2, len, sr);
  const chL = buf.getChannelData(0);
  const chR = buf.getChannelData(1);
  const freqs = [261.63, 329.63, 392.0, 523.25];
  freqs.forEach((f, idx) => {
    const start = Math.floor(idx * 0.45 * sr);
    for (let i = 0; i < Math.floor(0.9 * sr) && start + i < len; i += 1) {
      const t = i / sr;
      const env = Math.min(1, t / 0.02) * Math.exp(-t * 3.1) * 0.28;
      const s = Math.sin(2 * Math.PI * f * t) * env;
      chL[start + i] += s;
      chR[start + i] += s * 0.96;
    }
  });
  const wavBlob = encodeAudioBufferToWav(buf);
  const wavFile = new File([wavBlob], 'memo-accord-demo.wav', { type: 'audio/wav' });

  return [imgFile, csvFile, wavFile];
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function getSuggestedSkouarApp(mimeType: string, filename: string): {
  appId: 'karneto' | 'grille' | 'marge' | 'focale' | 'onde';
  label: string;
} | null {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
    return { appId: 'marge', label: 'Ouvrir dans Marge' };
  }
  if (lower.endsWith('.csv') || lower.endsWith('.tsv')) {
    return { appId: 'grille', label: 'Ouvrir dans Grille' };
  }
  if (lower.endsWith('.md') || lower.endsWith('.txt')) {
    return { appId: 'karneto', label: 'Envoyer vers Karneto' };
  }
  if (mimeType.startsWith('image/') && !lower.endsWith('.ico') && !lower.endsWith('.svg')) {
    return { appId: 'focale', label: 'Retoucher dans Focale' };
  }
  if (mimeType.startsWith('audio/')) {
    return { appId: 'onde', label: 'Monter dans Onde' };
  }
  return null;
}

export type { TargetFormat };
