/**
 * 100% offline simple bitmap-to-SVG vectorizer for logos, icons, and contrasted drawings.
 * Quantizes colors into 2..16 clean tones and traces horizontal run-length / merged contour paths
 * so the resulting SVG is genuinely scalable, clean, and lightweight.
 */

export interface VectorizeOptions {
  colorCount: 2 | 4 | 8 | 16;
  maxWidth?: number;
  removeWhiteBg?: boolean;
}

interface Rgb {
  r: number;
  g: number;
  b: number;
}

function rgbToHex(c: Rgb): string {
  const h = (n: number) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
  return `#${h(c.r)}${h(c.g)}${h(c.b)}`;
}

function colorDistSq(a: Rgb, b: Rgb): number {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return dr * dr + dg * dg + db * db;
}

function buildPalette(pixels: Uint8ClampedArray, colorCount: number): Rgb[] {
  if (colorCount === 2) {
    return [
      { r: 24, g: 24, b: 27 },
      { r: 255, g: 255, b: 255 },
    ];
  }

  // Sample pixels evenly and run compact k-means (6 iterations)
  const samples: Rgb[] = [];
  const totalPixels = pixels.length / 4;
  const step = Math.max(1, Math.floor(totalPixels / 2400));
  for (let i = 0; i < totalPixels; i += step) {
    const off = i * 4;
    if (pixels[off + 3] < 40) continue;
    samples.push({ r: pixels[off], g: pixels[off + 1], b: pixels[off + 2] });
  }
  if (samples.length === 0) return [{ r: 0, g: 0, b: 0 }];

  // Deterministic spread initialization
  const centroids: Rgb[] = [];
  for (let k = 0; k < colorCount; k += 1) {
    const idx = Math.floor((k * samples.length) / colorCount);
    centroids.push({ ...samples[idx] });
  }

  for (let iter = 0; iter < 6; iter += 1) {
    const sums = centroids.map(() => ({ r: 0, g: 0, b: 0, n: 0 }));
    for (const s of samples) {
      let best = 0;
      let bestD = Infinity;
      for (let k = 0; k < centroids.length; k += 1) {
        const d = colorDistSq(s, centroids[k]);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      sums[best].r += s.r;
      sums[best].g += s.g;
      sums[best].b += s.b;
      sums[best].n += 1;
    }
    for (let k = 0; k < centroids.length; k += 1) {
      if (sums[k].n > 0) {
        centroids[k] = {
          r: sums[k].r / sums[k].n,
          g: sums[k].g / sums[k].n,
          b: sums[k].b / sums[k].n,
        };
      }
    }
  }

  return centroids;
}

/**
 * Traces clean polygonal contour loops around all pixels belonging to a single color index
 * using directed boundary edges + collinear merging.
 */
function traceLayerPath(grid: Int16Array, width: number, height: number, targetColor: number): string {
  // Collect directed boundary edges (clockwise around filled pixel squares)
  const edgesByStart = new Map<number, number[]>();
  const key = (x: number, y: number) => y * (width + 1) + x;

  const addEdge = (x1: number, y1: number, x2: number, y2: number) => {
    const k1 = key(x1, y1);
    const k2 = key(x2, y2);
    const arr = edgesByStart.get(k1);
    if (arr) arr.push(k2);
    else edgesByStart.set(k1, [k2]);
  };

  for (let y = 0; y < height; y += 1) {
    const row = y * width;
    for (let x = 0; x < width; x += 1) {
      if (grid[row + x] !== targetColor) continue;
      // Top edge
      if (y === 0 || grid[(y - 1) * width + x] !== targetColor) addEdge(x, y, x + 1, y);
      // Right edge
      if (x === width - 1 || grid[row + x + 1] !== targetColor) addEdge(x + 1, y, x + 1, y + 1);
      // Bottom edge
      if (y === height - 1 || grid[(y + 1) * width + x] !== targetColor) addEdge(x + 1, y + 1, x, y + 1);
      // Left edge
      if (x === 0 || grid[row + x - 1] !== targetColor) addEdge(x, y + 1, x, y);
    }
  }

  const paths: string[] = [];
  const stride = width + 1;

  for (const [startKey, nexts] of edgesByStart.entries()) {
    while (nexts.length > 0) {
      const pts: Array<[number, number]> = [];
      let curr = startKey;
      let guard = 0;
      const maxSteps = width * height * 4;

      while (guard < maxSteps) {
        guard += 1;
        const x = curr % stride;
        const y = Math.floor(curr / stride);
        pts.push([x, y]);

        const list = edgesByStart.get(curr);
        if (!list || list.length === 0) break;
        const next = list.pop()!;
        if (next === startKey) break;
        curr = next;
      }

      if (pts.length < 3) continue;

      // Remove collinear intermediate vertices
      const simplified: Array<[number, number]> = [];
      const n = pts.length;
      for (let i = 0; i < n; i += 1) {
        const prev = pts[(i - 1 + n) % n];
        const p = pts[i];
        const next = pts[(i + 1) % n];
        const dx1 = p[0] - prev[0];
        const dy1 = p[1] - prev[1];
        const dx2 = next[0] - p[0];
        const dy2 = next[1] - p[1];
        if (dx1 * dy2 !== dy1 * dx2) {
          simplified.push(p);
        }
      }

      if (simplified.length < 3) continue;

      // Smooth 1-pixel staircase diagonals lightly using quadratic midpoint curves for clean vector feel
      if (simplified.length >= 6) {
        const m = simplified.length;
        const firstMidX = (simplified[m - 1][0] + simplified[0][0]) / 2;
        const firstMidY = (simplified[m - 1][1] + simplified[0][1]) / 2;
        const segs: string[] = [`M${firstMidX} ${firstMidY}`];
        for (let i = 0; i < m; i += 1) {
          const p = simplified[i];
          const next = simplified[(i + 1) % m];
          const midX = (p[0] + next[0]) / 2;
          const midY = (p[1] + next[1]) / 2;
          segs.push(`Q${p[0]} ${p[1]} ${midX} ${midY}`);
        }
        segs.push('Z');
        paths.push(segs.join(''));
      } else {
        const d =
          `M${simplified[0][0]} ${simplified[0][1]}` +
          simplified
            .slice(1)
            .map((p) => `L${p[0]} ${p[1]}`)
            .join('') +
          'Z';
        paths.push(d);
      }
    }
  }

  return paths.join('');
}

export function vectorizeCanvasToSvg(
  sourceCanvas: HTMLCanvasElement,
  options: VectorizeOptions,
): { svg: string; width: number; height: number; pathCount: number } {
  const maxW = options.maxWidth ?? 200;
  const ratio = Math.min(1, maxW / Math.max(sourceCanvas.width, sourceCanvas.height, 1));
  const w = Math.max(16, Math.round(sourceCanvas.width * ratio));
  const h = Math.max(16, Math.round(sourceCanvas.height * ratio));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d');
  if (!ctx) throw new Error('Contexte graphique indisponible pour la vectorisation.');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const palette = buildPalette(data, options.colorCount);

  // Assign each pixel to nearest palette entry (-1 = transparent / skipped white bg)
  const grid = new Int16Array(w * h);
  const counts = new Uint32Array(palette.length);

  for (let i = 0; i < w * h; i += 1) {
    const off = i * 4;
    const a = data[off + 3];
    if (a < 60) {
      grid[i] = -1;
      continue;
    }

    const r = data[off];
    const g = data[off + 1];
    const b = data[off + 2];

    if (options.colorCount === 2) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const idx = lum < 155 ? 0 : 1;
      grid[i] = idx;
      counts[idx] += 1;
    } else {
      let best = 0;
      let bestD = Infinity;
      for (let k = 0; k < palette.length; k += 1) {
        const d = colorDistSq({ r, g, b }, palette[k]);
        if (d < bestD) {
          bestD = d;
          best = k;
        }
      }
      grid[i] = best;
      counts[best] += 1;
    }
  }

  // Sort palette layers largest-area first so background shapes sit behind foreground details
  const layerOrder = palette
    .map((c, idx) => ({ idx, c, count: counts[idx] }))
    .filter((l) => l.count > 0)
    .sort((a, b) => b.count - a.count);

  const pathEls: string[] = [];
  for (const layer of layerOrder) {
    if (
      options.removeWhiteBg &&
      layer.c.r > 238 &&
      layer.c.g > 238 &&
      layer.c.b > 238
    ) {
      continue;
    }
    const d = traceLayerPath(grid, w, h, layer.idx);
    if (!d) continue;
    pathEls.push(`  <path fill="${rgbToHex(layer.c)}" d="${d}" />`);
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${sourceCanvas.width}" height="${sourceCanvas.height}" shape-rendering="geometricPrecision">\n${pathEls.join('\n')}\n</svg>\n`;

  return { svg, width: w, height: h, pathCount: pathEls.length };
}
