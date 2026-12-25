import JSZip from 'jszip';
import {
  CROP_RATIO_VALUES,
  type BlendModeId,
  type CompositionLayoutDef,
  type CompositionSlotStyleId,
  type ExifSummary,
  type ExportFormat,
  type FadeMaskId,
  type FrameConfig,
  type PhotoAdjustments,
  type PrivacyMask,
  type StylizeConfig,
  type WatermarkConfig,
} from './types';
import { applyStylizeEffect } from './stylizeEngine';

/** Lightweight pure-TS binary JPEG APP1/EXIF & GPS marker detector (zero external deps). */
export async function inspectExifFromBlob(blob: Blob): Promise<ExifSummary> {
  if (!blob.type.includes('jpeg') && !blob.type.includes('jpg')) {
    return { hasExif: false, hasGps: false };
  }
  try {
    const slice = await blob.slice(0, 131072).arrayBuffer();
    const bytes = new Uint8Array(slice);
    if (bytes.length < 12 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      return { hasExif: false, hasGps: false };
    }

    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      const marker = bytes[offset + 1];
      if (marker === 0xda || marker === 0xd9) break;
      const segLen = (bytes[offset + 2] << 8) | bytes[offset + 3];
      if (segLen < 2) break;

      if (marker === 0xe1 && offset + 10 < bytes.length) {
        const header = String.fromCharCode(
          bytes[offset + 4],
          bytes[offset + 5],
          bytes[offset + 6],
          bytes[offset + 7],
        );
        if (header === 'Exif') {
          const segSlice = bytes.subarray(
            offset + 4,
            Math.min(bytes.length, offset + 2 + segLen),
          );
          const textDecoder = new TextDecoder('latin1');
          const rawStr = textDecoder.decode(segSlice);
          let hasGps = /GPS|WGS-84/.test(rawStr);
          if (!hasGps) {
            for (let i = 0; i < segSlice.length - 1; i += 1) {
              if (
                (segSlice[i] === 0x88 && segSlice[i + 1] === 0x25) ||
                (segSlice[i] === 0x25 && segSlice[i + 1] === 0x88)
              ) {
                hasGps = true;
                break;
              }
            }
          }
          const camMatch =
            /(Canon|Nikon|SONY|FUJIFILM|Apple|iPhone|Samsung|Google|Pixel|LEICA|OLYMPUS|Panasonic|Xiaomi)/i.exec(
              rawStr,
            );
          return {
            hasExif: true,
            hasGps,
            cameraHint: camMatch ? camMatch[1] : undefined,
          };
        }
      }
      offset += 2 + segLen;
    }
  } catch {
    // Ignore binary parse errors
  }
  return { hasExif: false, hasGps: false };
}

/** Loads an HTMLImageElement cleanly from a Blob. */
export function loadImageFromBlob(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Impossible de décoder cette image.'));
    };
    img.src = url;
  });
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (n: number) => Math.max(0, Math.min(255, Math.round(n)));
  return (
    '#' +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

/** Extracts 5 distinct harmonic colors from an image using quantized color bucketing. */
export function extractHarmonicPalette(img: HTMLImageElement, count = 5): string[] {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return ['#4F5D95', '#8C7A6B', '#C9B79C', '#3A4F5C', '#D8CFC2'];
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const buckets = new Map<string, { r: number; g: number; b: number; n: number }>();
  for (let i = 0; i < data.length; i += 16) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const a = data[i + 3];
    if (a < 180) continue;
    const key = `${r >> 5}-${g >> 5}-${b >> 5}`;
    const entry = buckets.get(key);
    if (entry) {
      entry.r += r;
      entry.g += g;
      entry.b += b;
      entry.n += 1;
    } else {
      buckets.set(key, { r, g, b, n: 1 });
    }
  }

  const candidates = Array.from(buckets.values())
    .map((b) => ({
      r: b.r / b.n,
      g: b.g / b.n,
      b: b.b / b.n,
      n: b.n,
    }))
    .sort((a, b) => b.n - a.n);

  const chosen: { r: number; g: number; b: number }[] = [];
  for (const c of candidates) {
    const tooClose = chosen.some(
      (p) => Math.hypot(p.r - c.r, p.g - c.g, p.b - c.b) < 52,
    );
    if (!tooClose) {
      chosen.push(c);
      if (chosen.length >= count) break;
    }
  }

  if (chosen.length < count) {
    for (const c of candidates) {
      if (chosen.length >= count) break;
      if (!chosen.includes(c)) chosen.push(c);
    }
  }

  return chosen.map((c) => rgbToHex(c.r, c.g, c.b));
}

/** Generates a lightweight JPEG thumbnail for the local library grid. */
export function buildPhotoThumbnail(img: HTMLImageElement, maxSide = 480): string {
  const scale = Math.min(
    1,
    maxSide / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height),
  );
  const w = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const h = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(img, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export interface RenderPhotoOptions {
  img: HTMLImageElement;
  adjustments: PhotoAdjustments;
  masks: PrivacyMask[];
  watermark: WatermarkConfig;
  frame?: FrameConfig;
  stylize?: StylizeConfig;
  palette?: string[];
  maxSide?: number;
  bypassEdits?: boolean;
}

/** Deterministic pseudo-random helper so organic frames (torn/burned/punk) stay crisp without flickering on redraw. */
function seededNoise(i: number, seed = 42): number {
  const x = Math.sin(i * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Core non-destructive Canvas rendering pipeline.
 * All exports via Canvas automatically strip 100% of JPEG EXIF/GPS metadata.
 */
export function renderPhotoToCanvas(opts: RenderPhotoOptions): HTMLCanvasElement {
  const {
    img,
    adjustments,
    masks,
    watermark,
    frame,
    stylize,
    palette = [],
    maxSide,
    bypassEdits = false,
  } = opts;

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const swapDims = adjustments.rotation === 90 || adjustments.rotation === 270;
  const orientedW = swapDims ? srcH : srcW;
  const orientedH = swapDims ? srcW : srcH;

  const customW = Math.max(100, Math.min(6000, Math.round(adjustments.cropCustomW || orientedW)));
  const customH = Math.max(100, Math.min(6000, Math.round(adjustments.cropCustomH || orientedH)));
  const targetRatio =
    adjustments.cropRatio === 'custom'
      ? customW / customH
      : CROP_RATIO_VALUES[adjustments.cropRatio];

  let baseCropW = orientedW;
  let baseCropH = orientedH;
  if (targetRatio !== null) {
    const currentRatio = orientedW / orientedH;
    if (currentRatio > targetRatio) {
      baseCropH = orientedH;
      baseCropW = Math.round(orientedH * targetRatio);
    } else {
      baseCropW = orientedW;
      baseCropH = Math.round(orientedW / targetRatio);
    }
  }

  const zoom = bypassEdits ? 1 : Math.max(1, Math.min(3, adjustments.cropZoom ?? 1));
  const cropW = Math.max(16, Math.round(baseCropW / zoom));
  const cropH = Math.max(16, Math.round(baseCropH / zoom));

  const maxOffsetX = Math.max(0, (orientedW - cropW) / 2);
  const maxOffsetY = Math.max(0, (orientedH - cropH) / 2);
  const cropX = Math.round(maxOffsetX + adjustments.cropOffsetX * maxOffsetX);
  const cropY = Math.round(maxOffsetY + adjustments.cropOffsetY * maxOffsetY);

  // Desired natural output dimensions before optional preview maxSide cap
  const naturalOutW = adjustments.cropRatio === 'custom' ? customW : baseCropW;
  const naturalOutH = adjustments.cropRatio === 'custom' ? customH : baseCropH;
  const outScale = maxSide ? Math.min(1, maxSide / Math.max(naturalOutW, naturalOutH)) : 1;
  const photoW = Math.max(1, Math.round(naturalOutW * outScale));
  const photoH = Math.max(1, Math.round(naturalOutH * outScale));

  const orientedScale = maxSide
    ? Math.min(1, (maxSide * zoom) / Math.max(baseCropW, baseCropH))
    : 1;
  const orientedCanvas = document.createElement('canvas');
  orientedCanvas.width = Math.max(1, Math.round(orientedW * orientedScale));
  orientedCanvas.height = Math.max(1, Math.round(orientedH * orientedScale));
  const oCtx = orientedCanvas.getContext('2d')!;
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.save();
  oCtx.translate(orientedCanvas.width / 2, orientedCanvas.height / 2);
  oCtx.rotate((adjustments.rotation * Math.PI) / 180);
  oCtx.scale(adjustments.flipH ? -1 : 1, adjustments.flipV ? -1 : 1);
  const drawW = Math.round(srcW * orientedScale);
  const drawH = Math.round(srcH * orientedScale);
  oCtx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  oCtx.restore();

  const photoCanvas = document.createElement('canvas');
  photoCanvas.width = photoW;
  photoCanvas.height = photoH;
  const ctx = photoCanvas.getContext('2d')!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const sx = Math.round(cropX * orientedScale);
  const sy = Math.round(cropY * orientedScale);
  const sw = Math.max(1, Math.round(cropW * orientedScale));
  const sh = Math.max(1, Math.round(cropH * orientedScale));

  if (!bypassEdits) {
    const brightness = 100 + adjustments.exposure * 1.1;
    const contrast = 100 + adjustments.contrast * 1.15 + adjustments.clarity * 0.45;
    const saturate = adjustments.grayscale ? 0 : Math.max(0, 100 + adjustments.saturation);
    const sepia = Math.max(
      0,
      adjustments.sepia + (adjustments.warmth > 0 ? adjustments.warmth * 0.35 : 0),
    );
    const hueRotate = adjustments.warmth < 0 ? adjustments.warmth * 0.35 : 0;

    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) sepia(${sepia}%) hue-rotate(${hueRotate}deg)`;
  }

  ctx.drawImage(orientedCanvas, sx, sy, sw, sh, 0, 0, photoW, photoH);
  ctx.filter = 'none';

  if (!bypassEdits) {
    // Shadows & Highlights selective tone curve (fast per-pixel luminance weighting)
    const shadowsVal = adjustments.shadows ?? 0;
    const highlightsVal = adjustments.highlights ?? 0;
    if (shadowsVal !== 0 || highlightsVal !== 0) {
      const imgData = ctx.getImageData(0, 0, photoW, photoH);
      const d = imgData.data;
      const sFactor = shadowsVal / 50; // -1..1
      const hFactor = highlightsVal / 50; // -1..1
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
        // Shadow weight strongest in dark tones, highlight weight strongest in bright tones
        const swWeight = Math.pow(1 - lum, 2.1);
        const hwWeight = Math.pow(lum, 2.1);
        const delta = (sFactor * swWeight * 78) + (hFactor * hwWeight * 72);
        if (delta !== 0) {
          const nr = r + delta;
          const ng = g + delta;
          const nb = b + delta;
          d[i] = nr < 0 ? 0 : nr > 255 ? 255 : Math.round(nr);
          d[i + 1] = ng < 0 ? 0 : ng > 255 ? 255 : Math.round(ng);
          d[i + 2] = nb < 0 ? 0 : nb > 255 ? 255 : Math.round(nb);
        }
      }
      ctx.putImageData(imgData, 0, 0);
    }

    if (adjustments.warmth !== 0) {
      ctx.save();
      ctx.globalCompositeOperation = 'soft-light';
      const alpha = Math.min(0.28, Math.abs(adjustments.warmth) / 180);
      ctx.fillStyle =
        adjustments.warmth > 0
          ? `rgba(255, 178, 92, ${alpha})`
          : `rgba(74, 145, 226, ${alpha})`;
      ctx.fillRect(0, 0, photoW, photoH);
      ctx.restore();
    }

    if (adjustments.vignette > 0) {
      ctx.save();
      const cx = photoW / 2;
      const cy = photoH / 2;
      const outerR = Math.hypot(cx, cy);
      const grad = ctx.createRadialGradient(cx, cy, outerR * 0.42, cx, cy, outerR);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, `rgba(0,0,0,${(adjustments.vignette / 100) * 0.78})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, photoW, photoH);
      ctx.restore();
    }

    if (adjustments.grain > 0) {
      const grainCanvas = document.createElement('canvas');
      const gSize = 128;
      grainCanvas.width = gSize;
      grainCanvas.height = gSize;
      const gCtx = grainCanvas.getContext('2d')!;
      const imgData = gCtx.createImageData(gSize, gSize);
      const d = imgData.data;
      const intensity = adjustments.grain * 1.4;
      for (let i = 0; i < d.length; i += 4) {
        const v = 128 + (seededNoise(i, 7) - 0.5) * intensity * 2;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 48;
      }
      gCtx.putImageData(imgData, 0, 0);
      const pattern = ctx.createPattern(grainCanvas, 'repeat');
      if (pattern) {
        ctx.save();
        ctx.globalCompositeOperation = 'overlay';
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, photoW, photoH);
        ctx.restore();
      }
    }

    for (const mask of masks) {
      const mx = Math.max(0, Math.round(mask.x * photoW));
      const my = Math.max(0, Math.round(mask.y * photoH));
      const mw = Math.max(4, Math.min(photoW - mx, Math.round(mask.w * photoW)));
      const mh = Math.max(4, Math.min(photoH - my, Math.round(mask.h * photoH)));
      if (mw <= 0 || mh <= 0) continue;

      if (mask.mode === 'pixelate') {
        const block = Math.max(4, Math.round((Math.min(photoW, photoH) / 90) * (mask.strength / 4)));
        const smallW = Math.max(2, Math.round(mw / block));
        const smallH = Math.max(2, Math.round(mh / block));
        const tiny = document.createElement('canvas');
        tiny.width = smallW;
        tiny.height = smallH;
        const tCtx = tiny.getContext('2d')!;
        tCtx.drawImage(photoCanvas, mx, my, mw, mh, 0, 0, smallW, smallH);
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(tiny, 0, 0, smallW, smallH, mx, my, mw, mh);
        ctx.restore();
      } else {
        const pad = Math.round(mask.strength * 4);
        const sx = Math.max(0, mx - pad);
        const sy = Math.max(0, my - pad);
        const sw = Math.min(photoW - sx, mw + pad * 2);
        const sh = Math.min(photoH - sy, mh + pad * 2);
        const temp = document.createElement('canvas');
        temp.width = sw;
        temp.height = sh;
        const tCtx = temp.getContext('2d')!;
        tCtx.filter = `blur(${Math.max(4, Math.round(mask.strength * 2.4))}px)`;
        tCtx.drawImage(photoCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
        ctx.save();
        ctx.beginPath();
        ctx.rect(mx, my, mw, mh);
        ctx.clip();
        ctx.drawImage(temp, sx, sy);
        ctx.restore();
      }
    }

    if (stylize && stylize.effect !== 'none') {
      const stylizedCanvas = applyStylizeEffect(photoCanvas, stylize);
      if (stylizedCanvas !== photoCanvas) {
        ctx.clearRect(0, 0, photoW, photoH);
        ctx.drawImage(stylizedCanvas, 0, 0);
      }
    }

    if (watermark.enabled && watermark.text.trim()) {
      const baseFont =
        watermark.size === 'sm'
          ? Math.max(12, Math.round(photoW * 0.02))
          : watermark.size === 'lg'
            ? Math.max(18, Math.round(photoW * 0.038))
            : Math.max(14, Math.round(photoW * 0.028));
      const pad = Math.max(14, Math.round(photoW * 0.03));
      ctx.save();
      ctx.font = `500 ${baseFont}px system-ui, -apple-system, sans-serif`;
      ctx.globalAlpha = watermark.opacity;
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 6;
      ctx.fillStyle = '#FFFFFF';
      ctx.textBaseline = 'bottom';

      if (watermark.position === 'bl') {
        ctx.textAlign = 'left';
        ctx.fillText(watermark.text.trim(), pad, photoH - pad);
      } else if (watermark.position === 'bc') {
        ctx.textAlign = 'center';
        ctx.fillText(watermark.text.trim(), photoW / 2, photoH - pad);
      } else {
        ctx.textAlign = 'right';
        ctx.fillText(watermark.text.trim(), photoW - pad, photoH - pad);
      }
      ctx.restore();
    }
  }

  if (!frame || frame.style === 'none' || bypassEdits) {
    return photoCanvas;
  }

  return applyPhotoFrame(photoCanvas, frame, palette);
}

// ---------- 16 CREATIVE PROCEDURAL HIGH-RES PHOTO FRAMES ----------

function resolveFrameColors(
  tone: FrameConfig['tone'],
  palette: string[],
): { bg: string; ink: string; muted: string; border: string; accent: string } {
  const accent = palette[0] || '#4F5D95';
  if (tone === 'obsidian') {
    return { bg: '#161618', ink: '#F3F3F5', muted: '#9A9AA3', border: '#2D2D33', accent };
  }
  if (tone === 'cream') {
    return { bg: '#F7F3EA', ink: '#26231F', muted: '#7A7469', border: '#E4DCCE', accent };
  }
  if (tone === 'harmonic' && palette.length > 0) {
    return {
      bg: palette[0],
      ink: '#FFFFFF',
      muted: 'rgba(255,255,255,0.78)',
      border: 'rgba(255,255,255,0.25)',
      accent: palette[1] || '#FFFFFF',
    };
  }
  return { bg: '#FFFFFF', ink: '#1B1C20', muted: '#767982', border: '#E6E7EB', accent };
}

/** Traces an organic ragged path around a rectangle (for torn & burned paper). */
function traceOrganicRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  amp: number,
  step: number,
  seed: number,
): void {
  ctx.beginPath();
  let idx = 0;
  // Top edge
  for (let px = x; px <= x + w; px += step) {
    const jitter = (seededNoise(idx++, seed) - 0.5) * 2 * amp;
    if (px === x) ctx.moveTo(px, y + jitter);
    else ctx.lineTo(px, y + jitter);
  }
  // Right edge
  for (let py = y; py <= y + h; py += step) {
    const jitter = (seededNoise(idx++, seed) - 0.5) * 2 * amp;
    ctx.lineTo(x + w + jitter, py);
  }
  // Bottom edge
  for (let px = x + w; px >= x; px -= step) {
    const jitter = (seededNoise(idx++, seed) - 0.5) * 2 * amp;
    ctx.lineTo(px, y + h + jitter);
  }
  // Left edge
  for (let py = y + h; py >= y; py -= step) {
    const jitter = (seededNoise(idx++, seed) - 0.5) * 2 * amp;
    ctx.lineTo(x + jitter, py);
  }
  ctx.closePath();
}

/** Traces a scalloped / wavy sinusoidal border around a rectangle. */
function traceWaveRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  amp: number,
  waveLen: number,
): void {
  ctx.beginPath();
  const nx = Math.max(6, Math.round(w / waveLen));
  const ny = Math.max(6, Math.round(h / waveLen));
  const sx = w / nx;
  const sy = h / ny;

  ctx.moveTo(x, y);
  for (let i = 0; i < nx; i += 1) {
    const x1 = x + i * sx;
    const xm = x1 + sx / 2;
    const x2 = x1 + sx;
    ctx.quadraticCurveTo(xm, y - amp, x2, y);
  }
  for (let i = 0; i < ny; i += 1) {
    const y1 = y + i * sy;
    const ym = y1 + sy / 2;
    const y2 = y1 + sy;
    ctx.quadraticCurveTo(x + w + amp, ym, x + w, y2);
  }
  for (let i = 0; i < nx; i += 1) {
    const x1 = x + w - i * sx;
    const xm = x1 - sx / 2;
    const x2 = x1 - sx;
    ctx.quadraticCurveTo(xm, y + h + amp, x2, y + h);
  }
  for (let i = 0; i < ny; i += 1) {
    const y1 = y + h - i * sy;
    const ym = y1 - sy / 2;
    const y2 = y1 - sy;
    ctx.quadraticCurveTo(x - amp, ym, x, y2);
  }
  ctx.closePath();
}

/** Traces a sharp zigzag / sawtooth border around a rectangle. */
function traceZigzagRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  tooth: number,
): void {
  const nx = Math.max(10, Math.round(w / (tooth * 2)));
  const ny = Math.max(10, Math.round(h / (tooth * 2)));
  const sx = w / nx;
  const sy = h / ny;
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 0; i < nx; i += 1) {
    ctx.lineTo(x + i * sx + sx / 2, y - tooth);
    ctx.lineTo(x + (i + 1) * sx, y);
  }
  for (let i = 0; i < ny; i += 1) {
    ctx.lineTo(x + w + tooth, y + i * sy + sy / 2);
    ctx.lineTo(x + w, y + (i + 1) * sy);
  }
  for (let i = 0; i < nx; i += 1) {
    ctx.lineTo(x + w - i * sx - sx / 2, y + h + tooth);
    ctx.lineTo(x + w - (i + 1) * sx, y + h);
  }
  for (let i = 0; i < ny; i += 1) {
    ctx.lineTo(x - tooth, y + h - i * sy - sy / 2);
    ctx.lineTo(x, y + h - (i + 1) * sy);
  }
  ctx.closePath();
}

function drawFooterText(
  ctx: CanvasRenderingContext2D,
  caption: string,
  dateText: string,
  xLeft: number,
  xRight: number,
  yBaseline: number,
  fontSize: number,
  ink: string,
  muted: string,
  centered = false,
): void {
  if (!caption.trim() && !dateText.trim()) return;
  ctx.save();
  if (centered) {
    ctx.textAlign = 'center';
    const cx = (xLeft + xRight) / 2;
    if (caption.trim()) {
      ctx.fillStyle = ink;
      ctx.font = `500 ${fontSize}px Georgia, serif`;
      ctx.fillText(caption.trim(), cx, yBaseline);
    }
    if (dateText.trim()) {
      ctx.fillStyle = muted;
      ctx.font = `400 ${Math.max(10, Math.round(fontSize * 0.68))}px monospace`;
      ctx.fillText(
        dateText.trim(),
        cx,
        caption.trim() ? yBaseline + Math.round(fontSize * 0.95) : yBaseline,
      );
    }
  } else {
    if (caption.trim()) {
      ctx.fillStyle = ink;
      ctx.font = `500 ${fontSize}px Georgia, serif`;
      ctx.textAlign = 'left';
      ctx.fillText(caption.trim(), xLeft, yBaseline);
    }
    if (dateText.trim()) {
      ctx.fillStyle = muted;
      ctx.font = `400 ${Math.max(10, Math.round(fontSize * 0.78))}px monospace`;
      ctx.textAlign = 'right';
      ctx.fillText(dateText.trim(), xRight, yBaseline);
    }
  }
  ctx.restore();
}

function applyPhotoFrame(
  photoCanvas: HTMLCanvasElement,
  frame: FrameConfig,
  palette: string[],
): HTMLCanvasElement {
  const pw = photoCanvas.width;
  const ph = photoCanvas.height;
  const minSide = Math.min(pw, ph);
  const scale = frame.paddingScale || 1;
  const colors = resolveFrameColors(frame.tone, palette);
  const hasFooter = Boolean(frame.caption.trim() || frame.dateText.trim());

  // 1. GALLERY MAT
  if (frame.style === 'gallery') {
    const pad = Math.round(minSide * 0.1 * scale);
    const extraBottom = hasFooter ? Math.round(pad * 0.7) : 0;
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + extraBottom;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);

    ctx.strokeStyle = colors.border;
    ctx.lineWidth = Math.max(1, Math.round(minSide * 0.002));
    ctx.strokeRect(pad - 4, pad - 4, pw + 8, ph + 8);
    ctx.drawImage(photoCanvas, pad, pad);

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      pad,
      pad + pw,
      pad + ph + Math.round((pad + extraBottom) * 0.56),
      Math.max(13, Math.round(minSide * 0.028)),
      colors.ink,
      colors.muted,
    );
    return out;
  }

  // 2. POLAROID
  if (frame.style === 'polaroid') {
    const sidePad = Math.round(minSide * 0.065 * scale);
    const bottomPad = Math.round(minSide * 0.24 * scale);
    const out = document.createElement('canvas');
    out.width = pw + sidePad * 2;
    out.height = ph + sidePad + bottomPad;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(photoCanvas, sidePad, sidePad);
    ctx.strokeStyle = 'rgba(0,0,0,0.08)';
    ctx.lineWidth = 1;
    ctx.strokeRect(sidePad, sidePad, pw, ph);

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      sidePad,
      sidePad + pw,
      sidePad + ph + Math.round(bottomPad * 0.52),
      Math.max(15, Math.round(minSide * 0.036)),
      colors.ink,
      colors.muted,
      true,
    );
    return out;
  }

  // 3. 35MM FILM
  if (frame.style === 'film') {
    const railH = Math.round(minSide * 0.11 * scale);
    const sidePad = Math.round(minSide * 0.035 * scale);
    const out = document.createElement('canvas');
    out.width = pw + sidePad * 2;
    out.height = ph + railH * 2;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = '#121214';
    ctx.fillRect(0, 0, out.width, out.height);

    const holeW = Math.round(railH * 0.34);
    const holeH = Math.round(railH * 0.44);
    const gap = Math.round(holeW * 1.85);
    ctx.fillStyle = '#2A2A2F';
    for (let x = Math.round(gap * 0.5); x < out.width - holeW; x += gap) {
      const r = Math.max(2, Math.round(holeW * 0.18));
      ctx.beginPath();
      ctx.roundRect(x, Math.round((railH - holeH) / 2), holeW, holeH, r);
      ctx.roundRect(x, out.height - railH + Math.round((railH - holeH) / 2), holeW, holeH, r);
      ctx.fill();
    }
    ctx.drawImage(photoCanvas, sidePad, railH);

    const markFont = Math.max(10, Math.round(railH * 0.24));
    ctx.fillStyle = '#E09F3E';
    ctx.font = `600 ${markFont}px monospace`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText(frame.caption.trim() || 'FOCALE 400 · 36A', sidePad, out.height - Math.round(railH * 0.16));
    ctx.textAlign = 'right';
    ctx.fillText(
      frame.dateText.trim() || new Date().toLocaleDateString('fr-FR'),
      out.width - sidePad,
      out.height - Math.round(railH * 0.16),
    );
    return out;
  }

  // 4. PALETTE STRIP
  if (frame.style === 'palette') {
    const pad = Math.round(minSide * 0.055 * scale);
    const stripH = Math.round(minSide * 0.17 * scale);
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + stripH;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(photoCanvas, pad, pad);

    const swatches =
      palette.length > 0 ? palette.slice(0, 5) : ['#4F5D95', '#8C7A6B', '#C9B79C', '#3A4F5C', '#D8CFC2'];
    const swatchGap = Math.max(6, Math.round(pw * 0.015));
    const swatchW = (pw - swatchGap * (swatches.length - 1)) / swatches.length;
    const swatchY = pad + ph + Math.round(pad * 0.7);
    const swatchH = Math.round(stripH * 0.56);

    swatches.forEach((hex, idx) => {
      const sx = pad + idx * (swatchW + swatchGap);
      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.roundRect(sx, swatchY, swatchW, swatchH, Math.max(3, Math.round(swatchH * 0.14)));
      ctx.fill();

      ctx.fillStyle = colors.muted;
      ctx.font = `500 ${Math.max(10, Math.round(minSide * 0.019))}px monospace`;
      ctx.textAlign = 'center';
      ctx.fillText(hex, sx + swatchW / 2, swatchY + swatchH + Math.round(stripH * 0.28));
    });
    return out;
  }

  // 5. PAPIER DÉCHIRÉ (Hand-torn organic paper edge with soft drop shadow & fiber rim)
  if (frame.style === 'torn') {
    const pad = Math.round(minSide * 0.095 * scale);
    const extraBottom = hasFooter ? Math.round(pad * 0.65) : 0;
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + extraBottom;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);

    const amp = Math.max(5, Math.round(minSide * 0.014));
    const step = Math.max(8, Math.round(minSide * 0.018));

    // Outer white torn paper fiber backing with soft shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = Math.round(minSide * 0.025);
    ctx.shadowOffsetY = Math.round(minSide * 0.01);
    traceOrganicRectPath(
      ctx,
      pad - Math.round(amp * 1.1),
      pad - Math.round(amp * 1.1),
      pw + Math.round(amp * 2.2),
      ph + Math.round(amp * 2.2),
      amp * 1.15,
      step,
      19,
    );
    ctx.fillStyle = '#FAF8F3';
    ctx.fill();
    ctx.restore();

    // Inner clipped torn photo
    ctx.save();
    traceOrganicRectPath(ctx, pad + 2, pad + 2, pw - 4, ph - 4, amp * 0.75, step, 33);
    ctx.clip();
    ctx.drawImage(photoCanvas, pad, pad);
    ctx.restore();

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      pad,
      pad + pw,
      pad + ph + Math.round((pad + extraBottom) * 0.58),
      Math.max(13, Math.round(minSide * 0.028)),
      colors.ink,
      colors.muted,
    );
    return out;
  }

  // 6. PAPIER BRÛLÉ (Charred & scorched parchment edges)
  if (frame.style === 'burned') {
    const pad = Math.round(minSide * 0.095 * scale);
    const extraBottom = hasFooter ? Math.round(pad * 0.65) : 0;
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + extraBottom;
    const ctx = out.getContext('2d')!;
    // Warm parchment or user-chosen backdrop
    ctx.fillStyle = frame.tone === 'white' ? '#EFE4CE' : colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);

    const amp = Math.max(6, Math.round(minSide * 0.018));
    const step = Math.max(9, Math.round(minSide * 0.02));

    // Charred outer ash halo
    ctx.save();
    traceOrganicRectPath(ctx, pad - 2, pad - 2, pw + 4, ph + 4, amp * 1.1, step, 71);
    ctx.shadowColor = 'rgba(20, 10, 4, 0.72)';
    ctx.shadowBlur = Math.round(minSide * 0.035);
    ctx.fillStyle = '#1E1108';
    ctx.fill();
    ctx.restore();

    // Clipped photo with scorched inner burn gradient
    ctx.save();
    traceOrganicRectPath(ctx, pad + 2, pad + 2, pw - 4, ph - 4, amp * 0.9, step, 71);
    ctx.clip();
    ctx.drawImage(photoCanvas, pad, pad);

    // Inner amber/brown scorch glow along the edges
    const edgeThickness = Math.max(14, Math.round(minSide * 0.048));
    ctx.lineWidth = edgeThickness;
    ctx.strokeStyle = 'rgba(92, 46, 14, 0.58)';
    ctx.filter = `blur(${Math.max(4, Math.round(edgeThickness * 0.35))}px)`;
    ctx.stroke();

    ctx.filter = 'none';
    ctx.lineWidth = Math.max(3, Math.round(minSide * 0.009));
    ctx.strokeStyle = '#241207';
    ctx.stroke();
    ctx.restore();

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      pad,
      pad + pw,
      pad + ph + Math.round((pad + extraBottom) * 0.6),
      Math.max(13, Math.round(minSide * 0.028)),
      frame.tone === 'white' ? '#3B2314' : colors.ink,
      frame.tone === 'white' ? '#7A563C' : colors.muted,
    );
    return out;
  }

  // 7. VAGUE DOUCE (Scalloped wave cutout)
  if (frame.style === 'wave') {
    const pad = Math.round(minSide * 0.095 * scale);
    const extraBottom = hasFooter ? Math.round(pad * 0.65) : 0;
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + extraBottom;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);

    const amp = Math.max(7, Math.round(minSide * 0.022));
    const waveLen = Math.max(26, Math.round(minSide * 0.085));

    ctx.save();
    traceWaveRectPath(ctx, pad + amp, pad + amp, pw - amp * 2, ph - amp * 2, amp, waveLen);
    ctx.shadowColor = 'rgba(0,0,0,0.14)';
    ctx.shadowBlur = Math.round(minSide * 0.02);
    ctx.fillStyle = colors.bg;
    ctx.fill();
    ctx.restore();

    ctx.save();
    traceWaveRectPath(ctx, pad + amp, pad + amp, pw - amp * 2, ph - amp * 2, amp, waveLen);
    ctx.clip();
    ctx.drawImage(photoCanvas, pad, pad);
    ctx.restore();

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      pad,
      pad + pw,
      pad + ph + Math.round((pad + extraBottom) * 0.6),
      Math.max(13, Math.round(minSide * 0.028)),
      colors.ink,
      colors.muted,
      true,
    );
    return out;
  }

  // 8. TIMBRE-POSTE (Postage stamp perforated edges + subtle postmark)
  if (frame.style === 'stamp') {
    const outerPad = Math.round(minSide * 0.065 * scale);
    const stampPad = Math.round(minSide * 0.055 * scale);
    const totalPad = outerPad + stampPad;
    const out = document.createElement('canvas');
    out.width = pw + totalPad * 2;
    out.height = ph + totalPad * 2;
    const ctx = out.getContext('2d')!;

    // Desk backdrop (slightly contrasted so white perforations pop!)
    const deskBg = frame.tone === 'obsidian' ? '#0C0D10' : frame.tone === 'harmonic' ? colors.bg : '#E6E2D8';
    const stampPaper = frame.tone === 'obsidian' ? '#22242A' : '#FFFFFF';
    ctx.fillStyle = deskBg;
    ctx.fillRect(0, 0, out.width, out.height);

    const sx = outerPad;
    const sy = outerPad;
    const sw = pw + stampPad * 2;
    const sh = ph + stampPad * 2;

    // Stamp body with soft shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = Math.round(minSide * 0.025);
    ctx.shadowOffsetY = Math.round(minSide * 0.008);
    ctx.fillStyle = stampPaper;
    ctx.fillRect(sx, sy, sw, sh);
    ctx.restore();

    // Punch circular perforations along all 4 edges in deskBg color
    const r = Math.max(5, Math.round(minSide * 0.015));
    const spacing = Math.round(r * 3.1);
    ctx.fillStyle = deskBg;
    for (let x = sx; x <= sx + sw + 1; x += spacing) {
      ctx.beginPath();
      ctx.arc(x, sy, r, 0, Math.PI * 2);
      ctx.arc(x, sy + sh, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let y = sy; y <= sy + sh + 1; y += spacing) {
      ctx.beginPath();
      ctx.arc(sx, y, r, 0, Math.PI * 2);
      ctx.arc(sx + sw, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.drawImage(photoCanvas, totalPad, totalPad);

    // Subtle circular postal stamp mark in bottom-right corner
    const sealR = Math.max(24, Math.round(minSide * 0.065));
    const sealX = totalPad + pw - Math.round(sealR * 0.55);
    const sealY = totalPad + ph - Math.round(sealR * 0.55);
    ctx.save();
    ctx.translate(sealX, sealY);
    ctx.rotate(-0.28);
    ctx.globalAlpha = 0.52;
    ctx.strokeStyle = frame.tone === 'obsidian' ? '#F3F3F5' : '#2C313C';
    ctx.fillStyle = ctx.strokeStyle;
    ctx.lineWidth = Math.max(1.5, Math.round(minSide * 0.003));
    ctx.beginPath();
    ctx.arc(0, 0, sealR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, sealR * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = `700 ${Math.max(8, Math.round(sealR * 0.25))}px monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((frame.caption.trim() || 'POSTE').slice(0, 10).toUpperCase(), 0, -sealR * 0.16);
    ctx.fillText((frame.dateText.trim() || '2026').slice(0, 10), 0, sealR * 0.22);
    ctx.restore();
    return out;
  }

  // 9. POINTILLÉS COUTURE (Stitched craft notebook frame)
  if (frame.style === 'stitch') {
    const pad = Math.round(minSide * 0.095 * scale);
    const extraBottom = hasFooter ? Math.round(pad * 0.65) : 0;
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + extraBottom;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);

    ctx.drawImage(photoCanvas, pad, pad);

    // Outer dashed stitch border
    const stitchGap = Math.round(pad * 0.36);
    const dashLen = Math.max(6, Math.round(minSide * 0.016));
    ctx.save();
    ctx.strokeStyle = colors.accent;
    ctx.lineWidth = Math.max(2, Math.round(minSide * 0.004));
    ctx.setLineDash([dashLen, Math.round(dashLen * 0.75)]);
    ctx.beginPath();
    ctx.roundRect(
      stitchGap,
      stitchGap,
      out.width - stitchGap * 2,
      out.height - stitchGap * 2,
      Math.round(minSide * 0.015),
    );
    ctx.stroke();

    // Inner fine dotted line right around the photo
    ctx.strokeStyle = colors.muted;
    ctx.lineWidth = Math.max(1.5, Math.round(minSide * 0.0025));
    ctx.setLineDash([Math.round(dashLen * 0.4), Math.round(dashLen * 0.5)]);
    ctx.strokeRect(pad - 6, pad - 6, pw + 12, ph + 12);
    ctx.restore();

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      pad,
      pad + pw,
      pad + ph + Math.round((pad + extraBottom) * 0.56),
      Math.max(13, Math.round(minSide * 0.028)),
      colors.ink,
      colors.muted,
    );
    return out;
  }

  // 10. EN PICS (Retro pinking-shears zigzag cutout)
  if (frame.style === 'zigzag') {
    const pad = Math.round(minSide * 0.09 * scale);
    const extraBottom = hasFooter ? Math.round(pad * 0.65) : 0;
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + extraBottom;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);

    const tooth = Math.max(7, Math.round(minSide * 0.018));

    // Drop shadow behind zigzag frame
    ctx.save();
    traceZigzagRectPath(ctx, pad + tooth, pad + tooth, pw - tooth * 2, ph - tooth * 2, tooth);
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = Math.round(minSide * 0.02);
    ctx.fillStyle = colors.accent;
    ctx.fill();
    ctx.restore();

    ctx.save();
    traceZigzagRectPath(ctx, pad + tooth, pad + tooth, pw - tooth * 2, ph - tooth * 2, tooth);
    ctx.clip();
    ctx.drawImage(photoCanvas, pad, pad);
    ctx.restore();

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      pad,
      pad + pw,
      pad + ph + Math.round((pad + extraBottom) * 0.58),
      Math.max(13, Math.round(minSide * 0.028)),
      colors.ink,
      colors.muted,
      true,
    );
    return out;
  }

  // 11. PUNK / FANZINE (Tilted xerox cutout, bold stripes, duct tape corners, stencil stamp)
  if (frame.style === 'punk') {
    const pad = Math.round(minSide * 0.13 * scale);
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2;
    const ctx = out.getContext('2d')!;

    // Raw newsprint or dark punk backdrop
    const isLight = frame.tone === 'white' || frame.tone === 'cream';
    ctx.fillStyle = isLight ? '#EFECE4' : '#111113';
    ctx.fillRect(0, 0, out.width, out.height);

    // Halftone / punk diagonal hazard stripes in corners
    ctx.save();
    ctx.strokeStyle = isLight ? 'rgba(20,20,22,0.12)' : 'rgba(255,255,255,0.1)';
    ctx.lineWidth = Math.max(4, Math.round(minSide * 0.012));
    const step = Math.max(18, Math.round(minSide * 0.04));
    for (let x = -out.height; x < out.width + out.height; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + out.height, out.height);
      ctx.stroke();
    }
    ctx.restore();

    // Tilted offset neon-red/yellow zine backing block
    ctx.save();
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(0.025);
    ctx.fillStyle = frame.tone === 'harmonic' ? colors.accent : '#E11D48';
    ctx.fillRect(-pw / 2 + Math.round(minSide * 0.018), -ph / 2 + Math.round(minSide * 0.018), pw, ph);
    ctx.restore();

    // Slightly counter-tilted jagged photo cutout with thick ink border
    ctx.save();
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(-0.022);
    const amp = Math.max(4, Math.round(minSide * 0.01));
    traceOrganicRectPath(ctx, -pw / 2, -ph / 2, pw, ph, amp, Math.max(10, Math.round(minSide * 0.025)), 99);
    ctx.save();
    ctx.clip();
    ctx.drawImage(photoCanvas, -pw / 2, -ph / 2);
    ctx.restore();
    ctx.lineWidth = Math.max(4, Math.round(minSide * 0.01));
    ctx.strokeStyle = isLight ? '#111113' : '#F8FAFC';
    ctx.stroke();

    // Rough semi-transparent silver duct tape pieces on two opposite corners
    const tapeW = Math.round(minSide * 0.22);
    const tapeH = Math.round(minSide * 0.06);
    const drawTape = (tx: number, ty: number, rot: number) => {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(rot);
      ctx.fillStyle = 'rgba(210, 214, 220, 0.78)';
      ctx.fillRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
      ctx.strokeStyle = 'rgba(0,0,0,0.18)';
      ctx.lineWidth = 1;
      ctx.strokeRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
      ctx.restore();
    };
    drawTape(-pw / 2 + tapeW * 0.15, -ph / 2 + tapeH * 0.2, -0.68);
    drawTape(pw / 2 - tapeW * 0.15, ph / 2 - tapeH * 0.2, -0.62);
    ctx.restore();

    // Cutout ransom / zine label sticker at bottom-left
    const labelText = (frame.caption.trim() || 'NO RULES · RAW').toUpperCase();
    const fontSize = Math.max(14, Math.round(minSide * 0.032));
    ctx.save();
    ctx.font = `800 ${fontSize}px monospace`;
    const metrics = ctx.measureText(labelText);
    const boxW = metrics.width + Math.round(fontSize * 1.1);
    const boxH = Math.round(fontSize * 1.65);
    ctx.translate(pad + boxW / 2, out.height - Math.round(pad * 0.55));
    ctx.rotate(-0.035);
    ctx.fillStyle = '#FACC15';
    ctx.fillRect(-boxW / 2, -boxH / 2, boxW, boxH);
    ctx.fillStyle = '#111113';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(labelText, 0, 1);
    ctx.restore();

    return out;
  }

  // 12. SCOTCH WASHI (Slightly angled print taped with pastel Washi strips)
  if (frame.style === 'washi') {
    const pad = Math.round(minSide * 0.13 * scale);
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = frame.tone === 'white' ? '#F3EFE6' : colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);

    const border = Math.round(minSide * 0.03);
    ctx.save();
    ctx.translate(out.width / 2, out.height / 2);
    ctx.rotate(-0.018);

    // Print shadow + white border
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.22)';
    ctx.shadowBlur = Math.round(minSide * 0.032);
    ctx.shadowOffsetY = Math.round(minSide * 0.012);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(-pw / 2 - border, -ph / 2 - border, pw + border * 2, ph + border * 2);
    ctx.restore();

    ctx.drawImage(photoCanvas, -pw / 2, -ph / 2);

    // Two colorful translucent Washi tape strips at top corners
    const tapeW = Math.round(minSide * 0.21);
    const tapeH = Math.round(minSide * 0.058);
    const tapeColor1 = palette[1] || '#D9A79C';
    const tapeColor2 = palette[2] || '#8FA89B';
    const drawWashi = (tx: number, ty: number, rot: number, hex: string) => {
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(rot);
      ctx.globalAlpha = 0.78;
      ctx.fillStyle = hex;
      ctx.fillRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
      // Subtle stripe texture on tape
      ctx.fillStyle = 'rgba(255,255,255,0.24)';
      for (let i = -tapeW / 2 + 6; i < tapeW / 2; i += 14) {
        ctx.fillRect(i, -tapeH / 2, 4, tapeH);
      }
      ctx.restore();
    };
    drawWashi(-pw / 2 + tapeW * 0.12, -ph / 2 - border * 0.3, -0.58, tapeColor1);
    drawWashi(pw / 2 - tapeW * 0.12, -ph / 2 - border * 0.3, 0.52, tapeColor2);
    ctx.restore();

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      pad,
      pad + pw,
      out.height - Math.round(pad * 0.38),
      Math.max(13, Math.round(minSide * 0.028)),
      colors.ink,
      colors.muted,
      true,
    );
    return out;
  }

  // 13. ART DÉCO (Brass/gold geometric double line with stepped Gatsby corners)
  if (frame.style === 'artdeco') {
    const pad = Math.round(minSide * 0.115 * scale);
    const extraBottom = hasFooter ? Math.round(pad * 0.55) : 0;
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + extraBottom;
    const ctx = out.getContext('2d')!;
    const bg = frame.tone === 'white' ? '#141923' : colors.bg;
    const gold = frame.tone === 'cream' ? '#9A742B' : '#D4AF5A';
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(photoCanvas, pad, pad);

    const m1 = Math.round(pad * 0.36);
    const m2 = Math.round(pad * 0.54);
    const corner = Math.round(pad * 0.45);
    ctx.save();
    ctx.strokeStyle = gold;
    ctx.lineWidth = Math.max(2, Math.round(minSide * 0.0035));
    ctx.strokeRect(m1, m1, out.width - m1 * 2, out.height - m1 * 2);

    ctx.lineWidth = Math.max(1, Math.round(minSide * 0.002));
    ctx.strokeRect(m2, m2, out.width - m2 * 2, out.height - m2 * 2);

    // Stepped geometric squares at all 4 corners
    const corners = [
      [m1, m1],
      [out.width - m1 - corner, m1],
      [m1, out.height - m1 - corner],
      [out.width - m1 - corner, out.height - m1 - corner],
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = bg;
      ctx.fillRect(cx, cy, corner, corner);
      ctx.strokeRect(cx, cy, corner, corner);
      ctx.strokeRect(cx + 5, cy + 5, corner - 10, corner - 10);
    }
    ctx.restore();

    drawFooterText(
      ctx,
      frame.caption.toUpperCase(),
      frame.dateText,
      pad,
      pad + pw,
      pad + ph + Math.round((pad + extraBottom) * 0.56),
      Math.max(12, Math.round(minSide * 0.025)),
      gold,
      gold,
      true,
    );
    return out;
  }

  // 14. ARCHE ARCHITECTURALE (Rounded top arch window inside clean mat)
  if (frame.style === 'arch') {
    const pad = Math.round(minSide * 0.1 * scale);
    const extraBottom = hasFooter ? Math.round(pad * 0.7) : 0;
    const out = document.createElement('canvas');
    out.width = pw + pad * 2;
    out.height = ph + pad * 2 + extraBottom;
    const ctx = out.getContext('2d')!;
    ctx.fillStyle = colors.bg;
    ctx.fillRect(0, 0, out.width, out.height);

    const archRadius = Math.min(pw / 2, ph * 0.52);
    const traceArch = (x: number, y: number, w: number, h: number, r: number) => {
      ctx.beginPath();
      ctx.moveTo(x, y + h);
      ctx.lineTo(x, y + r);
      ctx.arc(x + w / 2, y + r, w / 2, Math.PI, 0, false);
      ctx.lineTo(x + w, y + h);
      ctx.closePath();
    };

    ctx.save();
    traceArch(pad, pad, pw, ph, archRadius);
    ctx.clip();
    ctx.drawImage(photoCanvas, pad, pad);
    ctx.restore();

    // Subtle hairline arch rule outside
    ctx.save();
    traceArch(pad - 6, pad - 6, pw + 12, ph + 12, archRadius + 6);
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = Math.max(1.5, Math.round(minSide * 0.0025));
    ctx.stroke();
    ctx.restore();

    drawFooterText(
      ctx,
      frame.caption,
      frame.dateText,
      pad,
      pad + pw,
      pad + ph + Math.round((pad + extraBottom) * 0.56),
      Math.max(13, Math.round(minSide * 0.028)),
      colors.ink,
      colors.muted,
      true,
    );
    return out;
  }

  // 15. NÉON DOUBLE HALO (Dark atmospheric backdrop with glowing double rim)
  const pad = Math.round(minSide * 0.1 * scale);
  const extraBottom = hasFooter ? Math.round(pad * 0.65) : 0;
  const out = document.createElement('canvas');
  out.width = pw + pad * 2;
  out.height = ph + pad * 2 + extraBottom;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = '#0A0B10';
  ctx.fillRect(0, 0, out.width, out.height);

  const glow1 = palette[1] || '#EC4899';
  const glow2 = palette[0] || '#38BDF8';

  ctx.save();
  ctx.shadowColor = glow1;
  ctx.shadowBlur = Math.round(minSide * 0.045);
  ctx.strokeStyle = glow1;
  ctx.lineWidth = Math.max(3, Math.round(minSide * 0.006));
  ctx.strokeRect(pad - 3, pad - 3, pw + 6, ph + 6);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = glow2;
  ctx.shadowBlur = Math.round(minSide * 0.03);
  ctx.strokeStyle = glow2;
  ctx.lineWidth = Math.max(1.5, Math.round(minSide * 0.003));
  const outer = Math.round(pad * 0.42);
  ctx.strokeRect(outer, outer, out.width - outer * 2, out.height - outer * 2);
  ctx.restore();

  ctx.drawImage(photoCanvas, pad, pad);

  drawFooterText(
    ctx,
    frame.caption,
    frame.dateText,
    pad,
    pad + pw,
    pad + ph + Math.round((pad + extraBottom) * 0.58),
    Math.max(13, Math.round(minSide * 0.028)),
    '#F8FAFC',
    glow2,
    true,
  );
  return out;
}

// ---------- MULTI-PHOTO COMPOSITION ENGINE (2 TO 5 PHOTOS) ----------

export interface CompositionSlotRenderInput {
  canvas: HTMLCanvasElement | null;
  offsetX: number; // -1..1
  offsetY: number; // -1..1
}

export interface RenderCompositionOptions {
  layout: CompositionLayoutDef;
  slots: CompositionSlotRenderInput[];
  width: number;
  height: number;
  gap: number;
  outerMargin: number;
  radius: number;
  bgColor: string;
  slotStyle: CompositionSlotStyleId;
  caption: string;
  dateText: string;
}

export function renderCompositionToCanvas(opts: RenderCompositionOptions): HTMLCanvasElement {
  const {
    layout,
    slots,
    width,
    height,
    gap,
    outerMargin,
    radius,
    bgColor,
    slotStyle,
    caption,
    dateText,
  } = opts;

  const hasFooter = Boolean(caption.trim() || dateText.trim());
  const footerH = hasFooter ? Math.round(Math.min(width, height) * 0.09) : 0;

  const out = document.createElement('canvas');
  out.width = width;
  out.height = height + footerH;
  const ctx = out.getContext('2d')!;
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, out.width, out.height);

  const areaX = outerMargin;
  const areaY = outerMargin;
  const areaW = Math.max(40, width - outerMargin * 2);
  const areaH = Math.max(40, height - outerMargin * 2);
  const halfGap = gap / 2;

  const isDarkBg = (() => {
    const clean = bgColor.replace('#', '');
    if (clean.length !== 6) return false;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return (r * 299 + g * 587 + b * 114) / 1000 < 120;
  })();

  const washiColors = ['#D9A79C', '#8FA89B', '#D6B87A', '#9FB4C7', '#C7A4B8'];

  layout.slots.forEach((rect, idx) => {
    const rawX = areaX + rect.x * areaW;
    const rawY = areaY + rect.y * areaH;
    const rawW = rect.w * areaW;
    const rawH = rect.h * areaH;

    const insetL = rect.x > 0.001 ? halfGap : 0;
    const insetR = rect.x + rect.w < 0.999 ? halfGap : 0;
    const insetT = rect.y > 0.001 ? halfGap : 0;
    const insetB = rect.y + rect.h < 0.999 ? halfGap : 0;

    const sx = Math.round(rawX + insetL);
    const sy = Math.round(rawY + insetT);
    const sw = Math.max(12, Math.round(rawW - insetL - insetR));
    const sh = Math.max(12, Math.round(rawH - insetT - insetB));
    const minSlot = Math.min(sw, sh);

    const slot = slots[idx];

    if (!slot?.canvas) {
      ctx.save();
      ctx.fillStyle = isDarkBg ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.05)';
      ctx.strokeStyle = isDarkBg ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.16)';
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, radius);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = isDarkBg ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.42)';
      ctx.font = `600 ${Math.max(16, Math.round(minSlot * 0.14))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Photo ${idx + 1}`, sx + sw / 2, sy + sh / 2);
      ctx.restore();
      return;
    }

    let drawX = sx;
    let drawY = sy;
    let drawW = sw;
    let drawH = sh;

    // Backing card for Polaroid or Washi instant prints
    if (slotStyle === 'polaroid') {
      const pSide = Math.max(6, Math.round(minSlot * 0.05));
      const pBot = Math.max(16, Math.round(minSlot * 0.16));
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.18)';
      ctx.shadowBlur = 12;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sh, Math.min(8, radius));
      ctx.fill();
      ctx.restore();
      drawX = sx + pSide;
      drawY = sy + pSide;
      drawW = Math.max(10, sw - pSide * 2);
      drawH = Math.max(10, sh - pSide - pBot);
    } else if (slotStyle === 'washi') {
      const border = Math.max(6, Math.round(minSlot * 0.045));
      const topRoom = Math.max(8, Math.round(minSlot * 0.055));
      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.18)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(sx, sy + topRoom, sw, sh - topRoom);
      ctx.restore();
      drawX = sx + border;
      drawY = sy + topRoom + border;
      drawW = Math.max(10, sw - border * 2);
      drawH = Math.max(10, sh - topRoom - border * 2);
    }

    // Cover-fit image inside draw rect with user offsetX/offsetY
    const src = slot.canvas;
    const srcRatio = src.width / src.height;
    const dstRatio = drawW / drawH;
    let cw = src.width;
    let ch = src.height;
    if (srcRatio > dstRatio) {
      ch = src.height;
      cw = src.height * dstRatio;
    } else {
      cw = src.width;
      ch = src.width / dstRatio;
    }
    const maxOX = Math.max(0, (src.width - cw) / 2);
    const maxOY = Math.max(0, (src.height - ch) / 2);
    const ox = maxOX + (slot.offsetX || 0) * maxOX;
    const oy = maxOY + (slot.offsetY || 0) * maxOY;

    // Pre-clip shadow/backing for burned paper
    const organicAmp = Math.max(4, Math.round(minSlot * 0.022));
    const organicStep = Math.max(9, Math.round(minSlot * 0.045));
    const waveAmp = Math.max(5, Math.round(minSlot * 0.028));
    const waveLen = Math.max(20, Math.round(minSlot * 0.13));
    const tooth = Math.max(5, Math.round(minSlot * 0.03));

    if (slotStyle === 'burned') {
      ctx.save();
      traceOrganicRectPath(
        ctx,
        drawX + organicAmp,
        drawY + organicAmp,
        drawW - organicAmp * 2,
        drawH - organicAmp * 2,
        organicAmp,
        organicStep,
        51 + idx * 11,
      );
      ctx.shadowColor = 'rgba(20, 10, 4, 0.58)';
      ctx.shadowBlur = Math.max(8, Math.round(minSlot * 0.04));
      ctx.fillStyle = '#201208';
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    if (slotStyle === 'torn') {
      traceOrganicRectPath(
        ctx,
        drawX + organicAmp,
        drawY + organicAmp,
        drawW - organicAmp * 2,
        drawH - organicAmp * 2,
        organicAmp * 0.9,
        organicStep,
        13 + idx * 7,
      );
    } else if (slotStyle === 'burned') {
      traceOrganicRectPath(
        ctx,
        drawX + organicAmp + 1,
        drawY + organicAmp + 1,
        drawW - (organicAmp + 1) * 2,
        drawH - (organicAmp + 1) * 2,
        organicAmp * 0.9,
        organicStep,
        51 + idx * 11,
      );
    } else if (slotStyle === 'wave') {
      traceWaveRectPath(
        ctx,
        drawX + waveAmp,
        drawY + waveAmp,
        drawW - waveAmp * 2,
        drawH - waveAmp * 2,
        waveAmp,
        waveLen,
      );
    } else if (slotStyle === 'zigzag') {
      traceZigzagRectPath(
        ctx,
        drawX + tooth,
        drawY + tooth,
        drawW - tooth * 2,
        drawH - tooth * 2,
        tooth,
      );
    } else {
      ctx.beginPath();
      ctx.roundRect(
        drawX,
        drawY,
        drawW,
        drawH,
        slotStyle === 'polaroid' || slotStyle === 'washi' ? 2 : radius,
      );
    }
    ctx.clip();
    ctx.drawImage(src, ox, oy, cw, ch, drawX, drawY, drawW, drawH);

    // Scorched inner halo along edges for burned style
    if (slotStyle === 'burned') {
      const edgeW = Math.max(10, Math.round(minSlot * 0.065));
      ctx.lineWidth = edgeW;
      ctx.strokeStyle = 'rgba(92, 46, 14, 0.56)';
      ctx.filter = `blur(${Math.max(3, Math.round(edgeW * 0.35))}px)`;
      ctx.stroke();
      ctx.filter = 'none';
      ctx.lineWidth = Math.max(2, Math.round(minSlot * 0.012));
      ctx.strokeStyle = '#241207';
      ctx.stroke();
    }
    ctx.restore();

    if (slotStyle === 'stitch') {
      ctx.save();
      ctx.strokeStyle = isDarkBg ? 'rgba(255,255,255,0.68)' : 'rgba(30,30,36,0.48)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.roundRect(drawX + 5, drawY + 5, drawW - 10, drawH - 10, Math.max(0, radius - 3));
      ctx.stroke();
      ctx.restore();
    }

    if (slotStyle === 'washi') {
      const tapeW = Math.max(36, Math.round(sw * 0.36));
      const tapeH = Math.max(12, Math.round(minSlot * 0.085));
      const topRoom = Math.max(8, Math.round(minSlot * 0.055));
      const angle = idx % 2 === 0 ? -0.08 : 0.07;
      ctx.save();
      ctx.translate(sx + sw / 2, sy + topRoom + tapeH * 0.15);
      ctx.rotate(angle);
      ctx.globalAlpha = 0.82;
      ctx.fillStyle = washiColors[idx % washiColors.length];
      ctx.fillRect(-tapeW / 2, -tapeH / 2, tapeW, tapeH);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      for (let tx = -tapeW / 2 + 5; tx < tapeW / 2; tx += 12) {
        ctx.fillRect(tx, -tapeH / 2, 3, tapeH);
      }
      ctx.restore();
    }
  });

  if (hasFooter) {
    const ink = isDarkBg ? '#F3F4F6' : '#1E2025';
    const muted = isDarkBg ? '#9CA3AF' : '#6B7280';
    drawFooterText(
      ctx,
      caption,
      dateText,
      outerMargin || 24,
      width - (outerMargin || 24),
      height + Math.round(footerH * 0.56),
      Math.max(16, Math.round(Math.min(width, height) * 0.028)),
      ink,
      muted,
    );
  }

  return out;
}

/**
 * Fast edge-aware unsharp mask (3×3 Gaussian kernel with contrast threshold)
 * that sharpens genuine edges after resizing without amplifying noise in flat zones.
 */
function applyAdaptiveUnsharpMask(
  canvas: HTMLCanvasElement,
  amount: number,
  threshold: number,
): void {
  const w = canvas.width;
  const h = canvas.height;
  if (w < 4 || h < 4 || amount <= 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const imgData = ctx.getImageData(0, 0, w, h);
  const src = imgData.data;
  const copy = new Uint8ClampedArray(src);

  const rowStride = w * 4;
  for (let y = 1; y < h - 1; y += 1) {
    const rowOff = y * rowStride;
    for (let x = 1; x < w - 1; x += 1) {
      const idx = rowOff + x * 4;
      for (let c = 0; c < 3; c += 1) {
        const center = copy[idx + c];
        const blur =
          (copy[idx - rowStride - 4 + c] +
            copy[idx - rowStride + c] * 2 +
            copy[idx - rowStride + 4 + c] +
            copy[idx - 4 + c] * 2 +
            center * 4 +
            copy[idx + 4 + c] * 2 +
            copy[idx + rowStride - 4 + c] +
            copy[idx + rowStride + c] * 2 +
            copy[idx + rowStride + 4 + c]) >>
          4;

        const diff = center - blur;
        if (Math.abs(diff) >= threshold) {
          const val = center + diff * amount;
          src[idx + c] = val < 0 ? 0 : val > 255 ? 255 : Math.round(val);
        }
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

/**
 * Multi-step progressive high-quality canvas resizer (supports ÷4, ÷3, ÷2, ×2, ×3).
 * Uses progressive stepping to eliminate downscale aliasing and reduce upscale stair-stepping,
 * paired with an optional edge-aware adaptive unsharp mask.
 */
export function resizeCanvasHighQuality(
  source: HTMLCanvasElement,
  scaleFactor: number,
  preserveSharpness = true,
  maxAllowedSide = 6000,
): HTMLCanvasElement {
  if (!Number.isFinite(scaleFactor) || Math.abs(scaleFactor - 1) < 0.005) {
    return source;
  }

  let targetW = Math.max(16, Math.round(source.width * scaleFactor));
  let targetH = Math.max(16, Math.round(source.height * scaleFactor));

  const largest = Math.max(targetW, targetH);
  if (largest > maxAllowedSide) {
    const cap = maxAllowedSide / largest;
    targetW = Math.max(16, Math.round(targetW * cap));
    targetH = Math.max(16, Math.round(targetH * cap));
  }

  let current = source;
  const isUpscaling = targetW > source.width || targetH > source.height;

  // Progressive multi-step resampling
  while (current.width !== targetW || current.height !== targetH) {
    let nextW: number;
    let nextH: number;
    if (isUpscaling) {
      nextW = Math.min(targetW, Math.max(current.width + 1, Math.round(current.width * 1.45)));
      nextH = Math.min(targetH, Math.max(current.height + 1, Math.round(current.height * 1.45)));
    } else {
      nextW = Math.max(targetW, Math.min(current.width - 1, Math.round(current.width * 0.55)));
      nextH = Math.max(targetH, Math.min(current.height - 1, Math.round(current.height * 0.55)));
    }

    const stepCanvas = document.createElement('canvas');
    stepCanvas.width = nextW;
    stepCanvas.height = nextH;
    const sCtx = stepCanvas.getContext('2d')!;
    sCtx.imageSmoothingEnabled = true;
    sCtx.imageSmoothingQuality = 'high';
    sCtx.drawImage(current, 0, 0, nextW, nextH);
    current = stepCanvas;
  }

  if (preserveSharpness) {
    if (isUpscaling) {
      applyAdaptiveUnsharpMask(current, scaleFactor >= 2.5 ? 0.42 : 0.3, 7);
    } else {
      applyAdaptiveUnsharpMask(current, 0.16, 6);
    }
  }

  return current;
}

/** Converts a rendered canvas to Blob with controlled format & quality (0..1). */
export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality: number,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Échec de l’encodage de l’image.'));
        else resolve(blob);
      },
      format,
      format === 'image/png' ? undefined : Math.max(0.1, Math.min(1, quality)),
    );
  });
}

/** Slices a rendered photo canvas horizontally into 2, 3, or 4 seamless panoramic slides. */
export function slicePanoramicSlides(
  sourceCanvas: HTMLCanvasElement,
  slideCount: 2 | 3 | 4,
  slideRatio: '4:5' | '1:1',
): HTMLCanvasElement[] {
  const ratio = slideRatio === '4:5' ? 4 / 5 : 1;
  const totalTargetRatio = ratio * slideCount;
  const srcW = sourceCanvas.width;
  const srcH = sourceCanvas.height;
  const currentRatio = srcW / srcH;

  let cropW = srcW;
  let cropH = srcH;
  if (currentRatio > totalTargetRatio) {
    cropH = srcH;
    cropW = Math.round(srcH * totalTargetRatio);
  } else {
    cropW = srcW;
    cropH = Math.round(srcW / totalTargetRatio);
  }

  const startX = Math.round((srcW - cropW) / 2);
  const startY = Math.round((srcH - cropH) / 2);
  const eachSrcW = cropW / slideCount;

  const outW = 1080;
  const outH = slideRatio === '4:5' ? 1350 : 1080;

  const slides: HTMLCanvasElement[] = [];
  for (let i = 0; i < slideCount; i += 1) {
    const c = document.createElement('canvas');
    c.width = outW;
    c.height = outH;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(
      sourceCanvas,
      startX + i * eachSrcW,
      startY,
      eachSrcW,
      cropH,
      0,
      0,
      outW,
      outH,
    );
    slides.push(c);
  }
  return slides;
}

/**
 * Analyzes an image's luminance histogram & saturation locally on a 128×128 sample
 * to produce natural, balanced 1-click Auto-Enhance adjustments.
 */
export function computeAutoAdjustments(img: HTMLImageElement): Partial<PhotoAdjustments> {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) {
    return { exposure: 4, contrast: 10, shadows: 12, highlights: -8, saturation: 8, clarity: 10 };
  }
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  const hist = new Uint32Array(256);
  let totalPixels = 0;
  let sumLum = 0;
  let sumSat = 0;
  let sumR = 0;
  let sumB = 0;

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
    hist[lum] += 1;
    sumLum += lum;
    sumR += r;
    sumB += b;
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    sumSat += maxC > 0 ? (maxC - minC) / maxC : 0;
    totalPixels += 1;
  }

  if (totalPixels === 0) {
    return { exposure: 4, contrast: 10, shadows: 10, highlights: -6, saturation: 6, clarity: 8 };
  }

  const percentile = (p: number) => {
    const target = totalPixels * p;
    let acc = 0;
    for (let i = 0; i < 256; i += 1) {
      acc += hist[i];
      if (acc >= target) return i;
    }
    return 128;
  };

  const meanLum = sumLum / totalPixels;
  const p5 = percentile(0.05);
  const p95 = percentile(0.95);
  const dynamicRange = Math.max(20, p95 - p5);
  const meanSat = sumSat / totalPixels;
  const rbDiff = (sumR - sumB) / totalPixels; // positive = warm, negative = cool

  // Gentle balanced corrections clamped to tasteful ranges
  const exposure = Math.max(-18, Math.min(22, Math.round((128 - meanLum) * 0.28)));
  const contrast = Math.max(-10, Math.min(24, Math.round((195 - dynamicRange) * 0.16)));
  const shadows = p5 < 32 ? Math.min(28, Math.round((36 - p5) * 0.75)) : 4;
  const highlights = p95 > 224 ? Math.max(-28, -Math.round((p95 - 220) * 0.75)) : -4;
  const saturation = Math.max(-8, Math.min(20, Math.round((0.36 - meanSat) * 48)));
  const warmth = Math.max(-10, Math.min(10, Math.round(-rbDiff * 0.14)));
  const clarity = dynamicRange < 175 ? 14 : 8;

  return {
    exposure,
    contrast,
    shadows,
    highlights,
    saturation,
    warmth,
    clarity,
    grayscale: false,
    sepia: 0,
  };
}

// ---------- DOUBLE EXPOSURE / TWO-PHOTO FUSION ENGINE ----------

export interface RenderFusionOptions {
  baseCanvas: HTMLCanvasElement;
  topCanvas: HTMLCanvasElement | null;
  blendMode: BlendModeId;
  opacity: number; // 0..1
  topZoom: number; // 0.5..2.5
  topOffsetX: number; // -1..1
  topOffsetY: number; // -1..1
  topRotation: number; // -180..180 deg
  fadeMask: FadeMaskId;
  fadeSoftness: number; // 0.15..1
}

export function renderDoubleExposureToCanvas(opts: RenderFusionOptions): HTMLCanvasElement {
  const {
    baseCanvas,
    topCanvas,
    blendMode,
    opacity,
    topZoom,
    topOffsetX,
    topOffsetY,
    topRotation,
    fadeMask,
    fadeSoftness,
  } = opts;

  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d')!;
  ctx.drawImage(baseCanvas, 0, 0);

  if (!topCanvas || opacity <= 0.005) {
    return out;
  }

  // Prepare transformed top layer on offscreen canvas so fade masks work cleanly
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const lCtx = layer.getContext('2d')!;
  lCtx.imageSmoothingEnabled = true;
  lCtx.imageSmoothingQuality = 'high';

  // Cover-fit topCanvas into base dimensions, then apply user zoom/pan/rotation
  const baseRatio = w / h;
  const topRatio = topCanvas.width / topCanvas.height;
  let drawW = w;
  let drawH = h;
  if (topRatio > baseRatio) {
    drawH = h * topZoom;
    drawW = drawH * topRatio;
  } else {
    drawW = w * topZoom;
    drawH = drawW / topRatio;
  }

  const panX = topOffsetX * w * 0.55;
  const panY = topOffsetY * h * 0.55;

  lCtx.save();
  lCtx.translate(w / 2 + panX, h / 2 + panY);
  lCtx.rotate((topRotation * Math.PI) / 180);
  lCtx.drawImage(topCanvas, -drawW / 2, -drawH / 2, drawW, drawH);
  lCtx.restore();

  // Optional directional or radial alpha fade mask on top layer
  if (fadeMask !== 'none') {
    lCtx.save();
    lCtx.globalCompositeOperation = 'destination-in';
    const soft = Math.max(0.15, Math.min(1, fadeSoftness));

    if (fadeMask === 'horizontal') {
      const start = Math.max(0, 0.5 - soft * 0.5);
      const end = Math.min(1, 0.5 + soft * 0.5);
      const grad = lCtx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(start, 'rgba(0,0,0,0)');
      grad.addColorStop(end, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,1)');
      lCtx.fillStyle = grad;
      lCtx.fillRect(0, 0, w, h);
    } else if (fadeMask === 'vertical') {
      const start = Math.max(0, 0.5 - soft * 0.5);
      const end = Math.min(1, 0.5 + soft * 0.5);
      const grad = lCtx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(start, 'rgba(0,0,0,1)');
      grad.addColorStop(end, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lCtx.fillStyle = grad;
      lCtx.fillRect(0, 0, w, h);
    } else if (fadeMask === 'radial') {
      const cx = w / 2;
      const cy = h / 2;
      const outer = Math.hypot(cx, cy) * 0.92;
      const inner = outer * Math.max(0.05, 0.72 - soft * 0.55);
      const grad = lCtx.createRadialGradient(cx, cy, inner, cx, cy, outer);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      lCtx.fillStyle = grad;
      lCtx.fillRect(0, 0, w, h);
    } else if (fadeMask === 'radial-inv') {
      const cx = w / 2;
      const cy = h / 2;
      const outer = Math.hypot(cx, cy) * 0.95;
      const inner = outer * Math.max(0.05, 0.65 - soft * 0.5);
      const grad = lCtx.createRadialGradient(cx, cy, inner, cx, cy, outer);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, 'rgba(0,0,0,1)');
      lCtx.fillStyle = grad;
      lCtx.fillRect(0, 0, w, h);
    }
    lCtx.restore();
  }

  ctx.save();
  ctx.globalCompositeOperation = blendMode;
  ctx.globalAlpha = Math.max(0, Math.min(1, opacity));
  ctx.drawImage(layer, 0, 0);
  ctx.restore();

  return out;
}

/** Exports an array of panoramic slide canvases as a single ZIP bundle. */
export async function buildPanoramicZip(
  slides: HTMLCanvasElement[],
  baseName: string,
): Promise<Blob> {
  const zip = new JSZip();
  const slug =
    baseName
      .replace(/\.[^.]+$/, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'panorama';

  for (let i = 0; i < slides.length; i += 1) {
    const blob = await canvasToBlob(slides[i], 'image/jpeg', 0.92);
    zip.file(`${slug}-slide-${i + 1}.jpg`, blob);
  }
  return zip.generateAsync({ type: 'blob' });
}
