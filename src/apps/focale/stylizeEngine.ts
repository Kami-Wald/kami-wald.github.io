import type { StylizeConfig } from './types';

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function seededRand(n: number, seed = 17): number {
  const x = Math.sin(n * 12.9898 + seed * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/** Fast luminance array (0..255) for edge/halftone filters. */
function extractLuminance(data: Uint8ClampedArray, w: number, h: number): Uint8Array {
  const lum = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    lum[p] = (data[i] * 77 + data[i + 1] * 150 + data[i + 2] * 29) >> 8;
  }
  return lum;
}

/** Fast Sobel gradient magnitude (0..255) for ink outlines. */
function computeSobelEdges(lum: Uint8Array, w: number, h: number): Uint8Array {
  const edges = new Uint8Array(w * h);
  for (let y = 1; y < h - 1; y += 1) {
    const row = y * w;
    for (let x = 1; x < w - 1; x += 1) {
      const idx = row + x;
      const tl = lum[idx - w - 1];
      const tc = lum[idx - w];
      const tr = lum[idx - w + 1];
      const ml = lum[idx - 1];
      const mr = lum[idx + 1];
      const bl = lum[idx + w - 1];
      const bc = lum[idx + w];
      const br = lum[idx + w + 1];

      const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const mag = Math.min(255, Math.abs(gx) + Math.abs(gy));
      edges[idx] = mag;
    }
  }
  return edges;
}

const CRAYON_PALETTE: [number, number, number][] = [
  [239, 68, 68],   // Rouge vif
  [249, 115, 22],  // Orange
  [250, 204, 21],  // Jaune soleil
  [34, 197, 94],   // Vert prairie
  [14, 165, 233],  // Bleu ciel
  [59, 130, 246],  // Bleu roi
  [168, 85, 247],  // Violet
  [236, 72, 153],  // Rose
  [146, 64, 14],   // Marron
  [250, 246, 238], // Papier blanc
  [38, 38, 46],    // Crayon noir
];

const GAMEBOY_PALETTE: [number, number, number][] = [
  [15, 56, 15],
  [48, 98, 48],
  [139, 172, 15],
  [155, 188, 15],
];

const BAYER_2X2 = [
  [0, 2],
  [3, 1],
];

function nearestColor(
  r: number,
  g: number,
  b: number,
  palette: [number, number, number][],
): [number, number, number] {
  let best = palette[0];
  let bestDist = Infinity;
  for (let i = 0; i < palette.length; i += 1) {
    const p = palette[i];
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    const d = dr * dr + dg * dg + db * db;
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  c.getContext('2d')!.drawImage(src, 0, 0);
  return c;
}

/**
 * Applies one of 18 real-time procedural artistic stylization filters to a photo canvas.
 * Operates 100% locally in-memory without modifying the source canvas.
 */
export function applyStylizeEffect(
  source: HTMLCanvasElement,
  config: StylizeConfig,
): HTMLCanvasElement {
  if (!config || config.effect === 'none' || config.intensity <= 0) {
    return source;
  }

  const w = source.width;
  const h = source.height;
  const minSide = Math.min(w, h);
  const intensity = Math.max(0.05, Math.min(1, config.intensity / 100));
  const scaleNorm = Math.max(0.05, Math.min(1, config.scale / 100));
  const mix = Math.max(0.1, Math.min(1, (config.mix ?? 100) / 100));

  let stylized: HTMLCanvasElement;

  switch (config.effect) {
    // 1. MANGA & TRAME (Inked B&W + Sobel outlines + crisp halftone dots)
    case 'manga': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      ctx.fillStyle = '#FAF9F5';
      ctx.fillRect(0, 0, w, h);

      const srcData = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const lum = extractLuminance(srcData, w, h);
      const edges = computeSobelEdges(lum, w, h);

      const cell = Math.max(4, Math.round((minSide / 150) * (0.65 + scaleNorm * 1.45)));
      const inkCutoff = 55 + intensity * 45;

      // Halftone screen dots in midtones & solid ink in deep shadows
      ctx.fillStyle = '#121318';
      for (let y = 0; y < h; y += cell) {
        for (let x = 0; x < w; x += cell) {
          const cx = Math.min(w - 1, x + (cell >> 1));
          const cy = Math.min(h - 1, y + (cell >> 1));
          const l = lum[cy * w + cx];
          if (l < inkCutoff) {
            ctx.fillRect(x, y, cell, cell);
          } else if (l < 220) {
            const darkness = 1 - (l - inkCutoff) / (220 - inkCutoff);
            const r = Math.max(0.8, (cell * 0.56) * Math.sqrt(darkness));
            ctx.beginPath();
            ctx.arc(x + cell / 2, y + cell / 2, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Overlay sharp manga ink linework from Sobel edges
      const outData = ctx.getImageData(0, 0, w, h);
      const d = outData.data;
      const edgeThreshold = Math.round(145 - intensity * 85);
      for (let i = 0, p = 0; p < edges.length; p += 1, i += 4) {
        if (edges[p] > edgeThreshold) {
          d[i] = 14;
          d[i + 1] = 14;
          d[i + 2] = 18;
        }
      }
      ctx.putImageData(outData, 0, 0);
      break;
    }

    // 2. BANDE DESSINÉE / COMICS (Bold posterized color flats + crisp black ink contours)
    case 'comic': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      // Slight pre-smooth to create clean flat comic fills
      ctx.filter = `blur(${Math.max(1, Math.round(scaleNorm * 2.4))}px) saturate(${115 + Math.round(intensity * 45)}%) contrast(${108 + Math.round(intensity * 22)}%)`;
      ctx.drawImage(source, 0, 0);
      ctx.filter = 'none';

      const smoothImg = ctx.getImageData(0, 0, w, h);
      const d = smoothImg.data;
      const origData = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const lum = extractLuminance(origData, w, h);
      const edges = computeSobelEdges(lum, w, h);

      const levels = Math.max(3, Math.round(7 - scaleNorm * 3.5));
      const step = 255 / (levels - 1);
      const edgeThresh = Math.round(165 - intensity * 95);

      for (let i = 0, p = 0; p < edges.length; p += 1, i += 4) {
        if (edges[p] > edgeThresh) {
          d[i] = 18;
          d[i + 1] = 18;
          d[i + 2] = 24;
        } else {
          d[i] = Math.round(Math.round(d[i] / step) * step);
          d[i + 1] = Math.round(Math.round(d[i + 1] / step) * step);
          d[i + 2] = Math.round(Math.round(d[i + 2] / step) * step);
        }
      }
      ctx.putImageData(smoothImg, 0, 0);
      break;
    }

    // 3. PASTEL DOUX (Soft chalky painterly blend + pastel lift + fine paper grain)
    case 'pastel': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      const blurPx = Math.max(1.5, scaleNorm * 4.5);
      ctx.filter = `blur(${blurPx}px) brightness(${106 + Math.round(intensity * 10)}%) contrast(${92 - Math.round(intensity * 10)}%) saturate(${92 + Math.round(intensity * 18)}%)`;
      ctx.drawImage(source, 0, 0);
      ctx.filter = 'none';

      // Soft chalk lift + delicate paper texture
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const lift = 28 * intensity;
      const grainAmp = 14 + scaleNorm * 18;
      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const i = (y * w + x) * 4;
          const paper = (seededRand(x * 3 + y * 13, 5) - 0.5) * grainAmp;
          const diag = Math.sin((x + y) * 0.45) * 4 * intensity;
          d[i] = clampByte(d[i] * (1 - 0.14 * intensity) + lift + paper + diag);
          d[i + 1] = clampByte(d[i + 1] * (1 - 0.14 * intensity) + lift * 0.96 + paper + diag);
          d[i + 2] = clampByte(d[i + 2] * (1 - 0.12 * intensity) + lift * 1.04 + paper + diag);
        }
      }
      ctx.putImageData(imgData, 0, 0);
      break;
    }

    // 4. CROQUIS CRAYON (Graphite pencil sketch on textured sketchbook paper)
    case 'sketch': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      const origData = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const lum = extractLuminance(origData, w, h);
      const edges = computeSobelEdges(lum, w, h);

      const outData = ctx.createImageData(w, h);
      const d = outData.data;
      const strokeBoost = 1.15 + intensity * 1.6;
      const hatchFreq = 0.25 + (1 - scaleNorm) * 0.45;

      for (let y = 0; y < h; y += 1) {
        for (let x = 0; x < w; x += 1) {
          const p = y * w + x;
          const i = p * 4;
          const edgeDark = Math.min(230, edges[p] * strokeBoost);
          // Subtle diagonal graphite shading in darker tones
          const hatchWave = Math.sin((x + y * 0.8) * hatchFreq) * 0.5 + 0.5;
          const shadowShade =
            lum[p] < 135 ? ((135 - lum[p]) / 135) * 85 * intensity * (0.45 + hatchWave * 0.55) : 0;
          const paperGrain = (seededRand(p, 11) - 0.5) * 14;
          const ink = Math.min(235, edgeDark + shadowShade);
          const v = 247 - ink + paperGrain;
          d[i] = clampByte(v);
          d[i + 1] = clampByte(v - 2);
          d[i + 2] = clampByte(v - 7);
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(outData, 0, 0);
      break;
    }

    // 5. DESSIN D'ENFANT (Playful wax-crayon fills + wobbly colored outlines on white paper)
    case 'child': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      ctx.fillStyle = '#FCFBF6';
      ctx.fillRect(0, 0, w, h);

      // Sample onto a coarse grid and draw chunky playful wax-crayon strokes
      const step = Math.max(7, Math.round((minSide / 72) * (0.6 + scaleNorm * 1.2)));
      const srcData = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const lum = extractLuminance(srcData, w, h);
      const edges = computeSobelEdges(lum, w, h);

      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Layer 1: playful angled crayon scribble fills
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const sx = Math.min(w - 1, x + (step >> 1));
          const sy = Math.min(h - 1, y + (step >> 1));
          const idx = (sy * w + sx) * 4;
          const r = srcData[idx];
          const g = srcData[idx + 1];
          const b = srcData[idx + 2];
          if (r > 236 && g > 236 && b > 236) continue; // leave paper white!

          const [cr, cg, cb] = nearestColor(r, g, b, CRAYON_PALETTE);
          const jitterX = (seededRand(x * 7 + y, 3) - 0.5) * step * 0.7;
          const jitterY = (seededRand(y * 11 + x, 9) - 0.5) * step * 0.7;
          const angle = -0.55 + (seededRand(x + y * 5, 21) - 0.5) * 0.5;
          const len = step * (0.9 + intensity * 0.65);

          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${0.62 + intensity * 0.28})`;
          ctx.lineWidth = Math.max(2.5, step * 0.62);
          ctx.beginPath();
          ctx.moveTo(x + jitterX - Math.cos(angle) * len * 0.5, y + jitterY - Math.sin(angle) * len * 0.5);
          ctx.lineTo(x + jitterX + Math.cos(angle) * len * 0.5, y + jitterY + Math.sin(angle) * len * 0.5);
          ctx.stroke();
        }
      }

      // Layer 2: wobbly felt-tip contours on strongest edges
      const edgeStep = Math.max(4, Math.round(step * 0.55));
      const edgeThresh = Math.round(150 - intensity * 75);
      ctx.lineWidth = Math.max(1.8, step * 0.24);
      for (let y = edgeStep; y < h - edgeStep; y += edgeStep) {
        for (let x = edgeStep; x < w - edgeStep; x += edgeStep) {
          if (edges[y * w + x] > edgeThresh) {
            const idx = (y * w + x) * 4;
            const [cr, cg, cb] = nearestColor(
              srcData[idx] * 0.6,
              srcData[idx + 1] * 0.6,
              srcData[idx + 2] * 0.6,
              CRAYON_PALETTE,
            );
            const jx = (seededRand(x * 13 + y, 41) - 0.5) * edgeStep * 0.8;
            const jy = (seededRand(y * 17 + x, 43) - 0.5) * edgeStep * 0.8;
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, 0.85)`;
            ctx.beginPath();
            ctx.moveTo(x + jx, y + jy);
            ctx.lineTo(x + jx + edgeStep * 0.75, y + jy + (seededRand(x + y, 47) - 0.5) * edgeStep);
            ctx.stroke();
          }
        }
      }
      break;
    }

    // 6. GRAVURE / LINOGRAVURE (Woodcut parallel lines whose width follows darkness)
    case 'engraving': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      ctx.fillStyle = '#F5F0E3';
      ctx.fillRect(0, 0, w, h);

      const srcData = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const lum = extractLuminance(srcData, w, h);

      const lineSpacing = Math.max(4, Math.round((minSide / 135) * (0.65 + scaleNorm * 1.45)));
      ctx.fillStyle = '#1B1A18';

      for (let y = 0; y < h; y += lineSpacing) {
        for (let x = 0; x < w; x += 2) {
          const waveY = y + Math.round(Math.sin(x * 0.035 + y * 0.02) * (lineSpacing * 0.22));
          const sy = Math.max(0, Math.min(h - 1, waveY));
          const l = lum[sy * w + x];
          const darkness = Math.max(0, 1 - l / 235) * (0.55 + intensity * 0.6);
          const thickness = Math.min(lineSpacing * 0.92, darkness * lineSpacing * 0.95);
          if (thickness > 0.65) {
            ctx.fillRect(x, sy - thickness / 2, 2.2, thickness);
          }
        }
      }
      break;
    }

    // 7. PIXEL ART (Crisp nearest-neighbor pixels + vibrant retro color quantization)
    case 'pixel': {
      const pixelSize = Math.max(3, Math.round((minSide / 110) * (0.45 + scaleNorm * 2.2)));
      const smallW = Math.max(8, Math.round(w / pixelSize));
      const smallH = Math.max(8, Math.round(h / pixelSize));

      const tiny = document.createElement('canvas');
      tiny.width = smallW;
      tiny.height = smallH;
      const tCtx = tiny.getContext('2d')!;
      tCtx.drawImage(source, 0, 0, smallW, smallH);

      // Quantize colors into crisp retro bands
      const imgData = tCtx.getImageData(0, 0, smallW, smallH);
      const d = imgData.data;
      const levels = Math.max(3, Math.round(10 - intensity * 6));
      const step = 255 / (levels - 1);
      for (let i = 0; i < d.length; i += 4) {
        d[i] = Math.round(Math.round(d[i] / step) * step);
        d[i + 1] = Math.round(Math.round(d[i + 1] / step) * step);
        d[i + 2] = Math.round(Math.round(d[i + 2] / step) * step);
      }
      tCtx.putImageData(imgData, 0, 0);

      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, 0, 0, smallW, smallH, 0, 0, w, h);
      break;
    }

    // 8. CONSOLE 4 VERTS (1989 handheld 4-tone olive green pixel art + Bayer dithering)
    case 'gameboy': {
      const pixelSize = Math.max(3, Math.round((minSide / 120) * (0.5 + scaleNorm * 1.9)));
      const smallW = Math.max(12, Math.round(w / pixelSize));
      const smallH = Math.max(12, Math.round(h / pixelSize));

      const tiny = document.createElement('canvas');
      tiny.width = smallW;
      tiny.height = smallH;
      const tCtx = tiny.getContext('2d')!;
      tCtx.drawImage(source, 0, 0, smallW, smallH);

      const imgData = tCtx.getImageData(0, 0, smallW, smallH);
      const d = imgData.data;
      const ditherAmp = 28 * intensity;

      for (let y = 0; y < smallH; y += 1) {
        for (let x = 0; x < smallW; x += 1) {
          const i = (y * smallW + x) * 4;
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const bayer = (BAYER_2X2[y & 1][x & 1] / 3 - 0.5) * ditherAmp;
          const adj = Math.max(0, Math.min(255, lum + bayer));
          const bucket = Math.min(3, Math.floor((adj / 256) * 4));
          const col = GAMEBOY_PALETTE[bucket];
          d[i] = col[0];
          d[i + 1] = col[1];
          d[i + 2] = col[2];
        }
      }
      tCtx.putImageData(imgData, 0, 0);

      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(tiny, 0, 0, smallW, smallH, 0, 0, w, h);
      break;
    }

    // 9. POP ART WARHOL (Bold 4-tone silkscreen poster colors)
    case 'popart': {
      stylized = cloneCanvas(source);
      const ctx = stylized.getContext('2d')!;
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      const palettes: [number, number, number][][] = [
        [
          [24, 18, 68],    // Indigo sombre
          [236, 72, 153],  // Magenta vif
          [34, 211, 238],  // Cyan électrique
          [253, 224, 71],  // Jaune pop
        ],
        [
          [20, 20, 26],
          [239, 68, 68],
          [251, 146, 60],
          [254, 240, 138],
        ],
        [
          [19, 42, 66],
          [139, 92, 246],
          [244, 114, 182],
          [167, 243, 208],
        ],
      ];
      const chosen = palettes[Math.min(palettes.length - 1, Math.floor(scaleNorm * palettes.length))];

      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const boosted = Math.max(0, Math.min(255, (lum - 128) * (1 + intensity * 0.5) + 128));
        const idx = boosted < 68 ? 0 : boosted < 132 ? 1 : boosted < 194 ? 2 : 3;
        const col = chosen[idx];
        d[i] = col[0];
        d[i + 1] = col[1];
        d[i + 2] = col[2];
      }
      ctx.putImageData(imgData, 0, 0);
      break;
    }

    // 10. MOSAÏQUE / VITRAIL (Glass tile grid with dark grout seams)
    case 'mosaic': {
      const tile = Math.max(8, Math.round((minSide / 58) * (0.55 + scaleNorm * 1.65)));
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      ctx.fillStyle = '#18181D';
      ctx.fillRect(0, 0, w, h);

      const srcData = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const grout = Math.max(1, Math.round(1 + intensity * 2.2));

      for (let y = 0; y < h; y += tile) {
        for (let x = 0; x < w; x += tile) {
          const sx = Math.min(w - 1, x + (tile >> 1));
          const sy = Math.min(h - 1, y + (tile >> 1));
          const i = (sy * w + sx) * 4;
          const r = srcData[i];
          const g = srcData[i + 1];
          const b = srcData[i + 2];
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          ctx.beginPath();
          ctx.roundRect(
            x + grout * 0.5,
            y + grout * 0.5,
            Math.max(2, tile - grout),
            Math.max(2, tile - grout),
            Math.min(4, tile * 0.16),
          );
          ctx.fill();

          // Subtle glass bevel specular highlight
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.fillRect(x + grout * 0.8, y + grout * 0.8, Math.max(1, tile - grout * 2), 2);
        }
      }
      break;
    }

    // 11. VAGUE LIQUIDE (Fluid sinusoidal wave ripple passing across the image)
    case 'wave': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      const srcImg = source.getContext('2d')!.getImageData(0, 0, w, h);
      const src = srcImg.data;
      const dstImg = ctx.createImageData(w, h);
      const dst = dstImg.data;

      const ampX = minSide * 0.048 * intensity;
      const ampY = minSide * 0.022 * intensity;
      const freqY = ((2 + scaleNorm * 10) * Math.PI * 2) / h;
      const freqX = ((1.5 + scaleNorm * 6) * Math.PI * 2) / w;

      for (let y = 0; y < h; y += 1) {
        const shiftX = Math.sin(y * freqY) * ampX;
        for (let x = 0; x < w; x += 1) {
          const shiftY = Math.cos(x * freqX) * ampY;
          const sx = Math.max(0, Math.min(w - 1, Math.round(x + shiftX)));
          const sy = Math.max(0, Math.min(h - 1, Math.round(y + shiftY)));
          const sIdx = (sy * w + sx) * 4;
          const dIdx = (y * w + x) * 4;
          dst[dIdx] = src[sIdx];
          dst[dIdx + 1] = src[sIdx + 1];
          dst[dIdx + 2] = src[sIdx + 2];
          dst[dIdx + 3] = 255;
        }
      }
      ctx.putImageData(dstImg, 0, 0);
      break;
    }

    // 12. TOURBILLON (Centered artistic spiral vortex twist)
    case 'swirl': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      const src = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const dstImg = ctx.createImageData(w, h);
      const dst = dstImg.data;

      const cx = w / 2;
      const cy = h / 2;
      const maxR = minSide * (0.35 + scaleNorm * 0.45);
      const twist = intensity * 4.2;

      for (let y = 0; y < h; y += 1) {
        const dy = y - cy;
        for (let x = 0; x < w; x += 1) {
          const dx = x - cx;
          const dist = Math.hypot(dx, dy);
          let sx = x;
          let sy = y;
          if (dist < maxR) {
            const pct = (maxR - dist) / maxR;
            const angle = pct * pct * twist;
            const sinA = Math.sin(angle);
            const cosA = Math.cos(angle);
            sx = Math.max(0, Math.min(w - 1, Math.round(cx + dx * cosA - dy * sinA)));
            sy = Math.max(0, Math.min(h - 1, Math.round(cy + dx * sinA + dy * cosA)));
          }
          const sIdx = (sy * w + sx) * 4;
          const dIdx = (y * w + x) * 4;
          dst[dIdx] = src[sIdx];
          dst[dIdx + 1] = src[sIdx + 1];
          dst[dIdx + 2] = src[sIdx + 2];
          dst[dIdx + 3] = 255;
        }
      }
      ctx.putImageData(dstImg, 0, 0);
      break;
    }

    // 13. GLITCH RVB (Chromatic split + horizontal displaced slices + subtle CRT scanlines)
    case 'glitch': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      const src = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const dstImg = ctx.createImageData(w, h);
      const dst = dstImg.data;

      const rgbShift = Math.max(3, Math.round(w * 0.025 * intensity));
      const sliceCount = Math.round(6 + scaleNorm * 14);
      const slices: { y0: number; y1: number; dx: number }[] = [];
      for (let s = 0; s < sliceCount; s += 1) {
        const y0 = Math.floor(seededRand(s * 3 + 1, 88) * h);
        const sh = Math.max(4, Math.round(seededRand(s * 5 + 2, 88) * (h * 0.06)));
        const dx = Math.round((seededRand(s * 7 + 3, 88) - 0.5) * w * 0.14 * intensity);
        slices.push({ y0, y1: y0 + sh, dx });
      }

      for (let y = 0; y < h; y += 1) {
        let sliceDx = 0;
        for (let s = 0; s < slices.length; s += 1) {
          if (y >= slices[s].y0 && y <= slices[s].y1) {
            sliceDx = slices[s].dx;
            break;
          }
        }
        const scanline = y % 3 === 0 ? 0.9 : 1;

        for (let x = 0; x < w; x += 1) {
          const rx = Math.max(0, Math.min(w - 1, x + sliceDx + rgbShift));
          const gx = Math.max(0, Math.min(w - 1, x + sliceDx));
          const bx = Math.max(0, Math.min(w - 1, x + sliceDx - rgbShift));
          const dIdx = (y * w + x) * 4;
          dst[dIdx] = Math.round(src[(y * w + rx) * 4] * scanline);
          dst[dIdx + 1] = Math.round(src[(y * w + gx) * 4 + 1] * scanline);
          dst[dIdx + 2] = Math.round(src[(y * w + bx) * 4 + 2] * scanline);
          dst[dIdx + 3] = 255;
        }
      }
      ctx.putImageData(dstImg, 0, 0);
      break;
    }

    // 14. KALÉIDOSCOPE (Hypnotic 8-sector radial mirror mandala)
    case 'kaleido': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      const src = source.getContext('2d')!.getImageData(0, 0, w, h).data;
      const dstImg = ctx.createImageData(w, h);
      const dst = dstImg.data;

      const cx = w / 2;
      const cy = h / 2;
      const sectors = Math.max(4, Math.round(4 + scaleNorm * 8)) * 2;
      const sectorAngle = (Math.PI * 2) / sectors;
      const rotOffset = intensity * Math.PI * 0.65;

      for (let y = 0; y < h; y += 1) {
        const dy = y - cy;
        for (let x = 0; x < w; x += 1) {
          const dx = x - cx;
          const r = Math.hypot(dx, dy);
          let a = Math.atan2(dy, dx) + Math.PI;
          const idx = Math.floor(a / sectorAngle);
          let localA = a - idx * sectorAngle;
          if (idx % 2 === 1) localA = sectorAngle - localA;
          const finalA = localA + rotOffset;

          const sx = Math.max(0, Math.min(w - 1, Math.round(cx + Math.cos(finalA) * r)));
          const sy = Math.max(0, Math.min(h - 1, Math.round(cy + Math.sin(finalA) * r)));
          const sIdx = (sy * w + sx) * 4;
          const dIdx = (y * w + x) * 4;
          dst[dIdx] = src[sIdx];
          dst[dIdx + 1] = src[sIdx + 1];
          dst[dIdx + 2] = src[sIdx + 2];
          dst[dIdx + 3] = 255;
        }
      }
      ctx.putImageData(dstImg, 0, 0);
      break;
    }

    // 15. FLOU DE MOUVEMENT (Directional kinetic pan streak)
    case 'motion': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      ctx.drawImage(source, 0, 0);

      const taps = 16;
      const angle = (scaleNorm - 0.5) * Math.PI; // -90°..+90°
      const maxDist = minSide * 0.08 * intensity;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      ctx.save();
      for (let i = 1; i <= taps; i += 1) {
        const frac = (i / taps - 0.5) * 2; // -1..1
        ctx.globalAlpha = 1 / (i + 1.4);
        ctx.drawImage(source, frac * maxDist * cosA, frac * maxDist * sinA);
      }
      ctx.restore();
      break;
    }

    // 16. FLOU ZOOM RADIAL (Dynamic hyper-speed burst radiating from center)
    case 'radial': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;
      ctx.drawImage(source, 0, 0);

      const steps = 14;
      const maxZoom = 1 + (0.08 + intensity * 0.24) * (0.6 + scaleNorm * 0.8);
      ctx.save();
      for (let i = 1; i <= steps; i += 1) {
        const z = 1 + ((maxZoom - 1) * i) / steps;
        const dw = w * z;
        const dh = h * z;
        ctx.globalAlpha = 0.22 * (1 - i / (steps + 3));
        ctx.drawImage(source, (w - dw) / 2, (h - dh) / 2, dw, dh);
      }
      ctx.restore();
      break;
    }

    // 17. EFFET MAQUETTE / TILT-SHIFT (Sharp central focal plane + dreamy blurred top/bottom)
    case 'tiltshift': {
      stylized = document.createElement('canvas');
      stylized.width = w;
      stylized.height = h;
      const ctx = stylized.getContext('2d')!;

      // Slightly boost miniature vibrancy
      ctx.filter = `saturate(${108 + Math.round(intensity * 28)}%) contrast(${104 + Math.round(intensity * 10)}%)`;
      ctx.drawImage(source, 0, 0);
      ctx.filter = 'none';

      // Create blurred copy
      const blurred = document.createElement('canvas');
      blurred.width = w;
      blurred.height = h;
      const bCtx = blurred.getContext('2d')!;
      bCtx.filter = `blur(${Math.max(4, Math.round(minSide * 0.018 * intensity))}px) saturate(${108 + Math.round(intensity * 28)}%)`;
      bCtx.drawImage(source, 0, 0);
      bCtx.filter = 'none';

      // Mask blurred copy so center band remains razor-sharp
      const focusCenterY = h * (0.25 + scaleNorm * 0.5);
      const sharpHalf = h * 0.14;
      const fadeSpan = h * 0.2;

      bCtx.save();
      bCtx.globalCompositeOperation = 'destination-in';
      const grad = bCtx.createLinearGradient(0, 0, 0, h);
      const topBlurEnd = Math.max(0, (focusCenterY - sharpHalf - fadeSpan) / h);
      const sharpTop = Math.max(topBlurEnd, (focusCenterY - sharpHalf) / h);
      const sharpBot = Math.min(1, (focusCenterY + sharpHalf) / h);
      const botBlurStart = Math.min(1, (focusCenterY + sharpHalf + fadeSpan) / h);

      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(topBlurEnd, 'rgba(0,0,0,1)');
      grad.addColorStop(sharpTop, 'rgba(0,0,0,0)');
      grad.addColorStop(sharpBot, 'rgba(0,0,0,0)');
      grad.addColorStop(botBlurStart, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,1)');
      bCtx.fillStyle = grad;
      bCtx.fillRect(0, 0, w, h);
      bCtx.restore();

      ctx.drawImage(blurred, 0, 0);
      break;
    }

    // 18. HALO RÊVEUR / ORTON GLOW (Ethereal cinema bloom)
    case 'dreamy': {
      stylized = cloneCanvas(source);
      const ctx = stylized.getContext('2d')!;

      const glow = document.createElement('canvas');
      glow.width = w;
      glow.height = h;
      const gCtx = glow.getContext('2d')!;
      const blurPx = Math.max(6, Math.round(minSide * (0.012 + scaleNorm * 0.032)));
      gCtx.filter = `blur(${blurPx}px) brightness(${112 + Math.round(intensity * 24)}%) saturate(${115 + Math.round(intensity * 25)}%)`;
      gCtx.drawImage(source, 0, 0);
      gCtx.filter = 'none';

      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.25 + intensity * 0.35;
      ctx.drawImage(glow, 0, 0);
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.35 + intensity * 0.35;
      ctx.drawImage(glow, 0, 0);
      ctx.restore();
      break;
    }

    default:
      return source;
  }

  // Optional blend mix with original unstylized canvas
  if (mix < 0.995) {
    const blended = cloneCanvas(source);
    const bCtx = blended.getContext('2d')!;
    bCtx.save();
    bCtx.globalAlpha = mix;
    bCtx.drawImage(stylized, 0, 0);
    bCtx.restore();
    return blended;
  }

  return stylized;
}
