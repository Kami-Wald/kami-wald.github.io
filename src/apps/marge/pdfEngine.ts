import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, degrees, rgb } from 'pdf-lib';
import type {
  MargeAnnotation,
  MargeDocument,
  PageDescriptor,
  PdfSearchHit,
} from './types';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;

export type LoadedPdf = pdfjsLib.PDFDocumentProxy;

const loadingTasks = new WeakMap<LoadedPdf, pdfjsLib.PDFDocumentLoadingTask>();

export async function disposePdf(pdf: LoadedPdf | null | undefined): Promise<void> {
  if (!pdf) return;
  const task = loadingTasks.get(pdf);
  if (task) {
    loadingTasks.delete(pdf);
    await task.destroy();
  } else {
    await pdf.cleanup();
  }
}

function hexToRgb01(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return { r: 0.1, g: 0.1, b: 0.1 };
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

function sanitizePdfWinAnsi(text: string): string {
  // Standard Helvetica font uses WinAnsi encoding — normalize special glyphs safely
  return text
    .replace(/✓/g, 'V')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/…/g, '...')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/[^\x20-\xFF]/g, ' ');
}

export async function loadPdfFromBlob(blob: Blob): Promise<LoadedPdf> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const doc = await loadingTask.promise;
  loadingTasks.set(doc, loadingTask);
  return doc;
}

export async function renderPdfPageToCanvas(
  pdf: LoadedPdf,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  scale: number,
  extraRotation = 0,
): Promise<{ width: number; height: number; cancel: () => void }> {
  const page = await pdf.getPage(pageNumber);
  const totalRotation = (page.rotate + extraRotation) % 360;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({ scale, rotation: totalRotation });
  const hiResViewport = page.getViewport({ scale: scale * dpr, rotation: totalRotation });

  canvas.width = Math.floor(hiResViewport.width);
  canvas.height = Math.floor(hiResViewport.height);
  canvas.style.width = `${Math.floor(viewport.width)}px`;
  canvas.style.height = `${Math.floor(viewport.height)}px`;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return {
      width: viewport.width,
      height: viewport.height,
      cancel: () => {},
    };
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const renderTask = page.render({
    canvas,
    canvasContext: ctx,
    viewport: hiResViewport,
  });

  await renderTask.promise;

  return {
    width: Math.floor(viewport.width),
    height: Math.floor(viewport.height),
    cancel: () => renderTask.cancel(),
  };
}

export async function renderPageThumbnailDataUrl(
  pdf: LoadedPdf,
  pageNumber = 1,
  targetWidth = 260,
): Promise<string> {
  const page = await pdf.getPage(pageNumber);
  const baseViewport = page.getViewport({ scale: 1 });
  const scale = targetWidth / Math.max(baseViewport.width, 1);
  const viewport = page.getViewport({ scale });

  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  return canvas.toDataURL('image/jpeg', 0.82);
}

export async function searchPdfText(pdf: LoadedPdf, rawQuery: string): Promise<PdfSearchHit[]> {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return [];

  const hits: PdfSearchHit[] = [];
  for (let p = 1; p <= pdf.numPages; p += 1) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const fullText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ');
    const lower = fullText.toLowerCase();
    const firstIdx = lower.indexOf(query);
    if (firstIdx === -1) continue;

    let count = 0;
    let searchFrom = 0;
    while (true) {
      const idx = lower.indexOf(query, searchFrom);
      if (idx === -1) break;
      count += 1;
      searchFrom = idx + query.length;
    }

    const start = Math.max(0, firstIdx - 38);
    const end = Math.min(fullText.length, firstIdx + query.length + 52);
    const snippet =
      (start > 0 ? '…' : '') + fullText.slice(start, end).trim() + (end < fullText.length ? '…' : '');
    hits.push({ page: p, snippet, count });
  }
  return hits;
}

export async function mergePdfBlobs(blobs: Blob[]): Promise<{ blob: Blob; pageCount: number }> {
  const merged = await PDFDocument.create();
  for (const b of blobs) {
    const bytes = await b.arrayBuffer();
    const src = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
  }
  const outBytes = await merged.save();
  return {
    blob: new Blob([outBytes as BlobPart], { type: 'application/pdf' }),
    pageCount: merged.getPageCount(),
  };
}

export async function rebuildPdfFromDescriptors(
  originalBlob: Blob,
  insertedBlobs: Blob[],
  descriptors: PageDescriptor[],
): Promise<{ blob: Blob; pageCount: number }> {
  const originalDoc = await PDFDocument.load(await originalBlob.arrayBuffer());
  const insertedDocs = await Promise.all(
    insertedBlobs.map(async (b) => PDFDocument.load(await b.arrayBuffer())),
  );

  const output = await PDFDocument.create();
  for (const desc of descriptors) {
    const sourceDoc =
      desc.source === 'original'
        ? originalDoc
        : insertedDocs[desc.insertedIndex ?? 0];
    if (!sourceDoc) continue;
    const [copiedPage] = await output.copyPages(sourceDoc, [desc.sourcePageIndex]);
    if (desc.rotation !== 0) {
      const existingAngle = copiedPage.getRotation().angle;
      copiedPage.setRotation(degrees((existingAngle + desc.rotation) % 360));
    }
    output.addPage(copiedPage);
  }

  const outBytes = await output.save();
  return {
    blob: new Blob([outBytes as BlobPart], { type: 'application/pdf' }),
    pageCount: output.getPageCount(),
  };
}

async function drawAnnotationsOn2DContext(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  annotations: MargeAnnotation[],
): Promise<void> {
  for (const ann of annotations) {
    if (ann.type === 'highlight') {
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = ann.color;
      ctx.fillRect(ann.x * width, ann.y * height, ann.w * width, ann.h * height);
      ctx.restore();
    } else if (ann.type === 'redact') {
      ctx.save();
      ctx.fillStyle = '#0D0E0E';
      ctx.fillRect(ann.x * width, ann.y * height, ann.w * width, ann.h * height);
      ctx.restore();
    } else if (ann.type === 'draw' && ann.points.length > 1) {
      ctx.save();
      ctx.strokeStyle = ann.color;
      ctx.lineWidth = Math.max(2, ann.strokeWidth * (width / 700));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(ann.points[0].x * width, ann.points[0].y * height);
      for (let i = 1; i < ann.points.length; i += 1) {
        ctx.lineTo(ann.points[i].x * width, ann.points[i].y * height);
      }
      ctx.stroke();
      ctx.restore();
    } else if (ann.type === 'text') {
      ctx.save();
      const px = Math.max(11, Math.round(ann.fontSize * height));
      ctx.font = `500 ${px}px "Plus Jakarta Sans", sans-serif`;
      ctx.fillStyle = ann.color;
      ctx.textBaseline = 'top';
      const lines = ann.text.split('\n');
      lines.forEach((line, idx) => {
        ctx.fillText(line, ann.x * width, ann.y * height + idx * px * 1.25);
      });
      ctx.restore();
    } else if (ann.type === 'stamp') {
      ctx.save();
      const sx = ann.x * width;
      const sy = ann.y * height;
      const sw = ann.w * width;
      const sh = ann.h * height;
      if (ann.variant === 'check') {
        ctx.strokeStyle = ann.color;
        ctx.lineWidth = Math.max(2.5, width / 260);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(sx + sw * 0.18, sy + sh * 0.55);
        ctx.lineTo(sx + sw * 0.42, sy + sh * 0.8);
        ctx.lineTo(sx + sw * 0.85, sy + sh * 0.22);
        ctx.stroke();
      } else {
        ctx.strokeStyle = ann.color;
        ctx.lineWidth = Math.max(1.8, width / 420);
        ctx.strokeRect(sx, sy, sw, sh);
        ctx.fillStyle = ann.color;
        const fontPx = Math.max(10, Math.round(sh * 0.48));
        ctx.font = `700 ${fontPx}px "Plus Jakarta Sans", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ann.label, sx + sw / 2, sy + sh / 2);
      }
      ctx.restore();
    } else if (ann.type === 'signature') {
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.onload = () => {
          ctx.drawImage(img, ann.x * width, ann.y * height, ann.w * width, ann.h * height);
          resolve();
        };
        img.onerror = () => resolve();
        img.src = ann.dataUrl;
      });
    }
  }
}

export async function exportPageAsPngBlob(
  pdf: LoadedPdf,
  pageNumber: number,
  annotations: MargeAnnotation[],
  extraRotation = 0,
): Promise<Blob> {
  const page = await pdf.getPage(pageNumber);
  const totalRotation = (page.rotate + extraRotation) % 360;
  const viewport = page.getViewport({ scale: 2, rotation: totalRotation });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Contexte graphique indisponible.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;

  const pageAnns = annotations.filter((a) => a.page === pageNumber);
  await drawAnnotationsOn2DContext(ctx, canvas.width, canvas.height, pageAnns);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png'),
  );
  if (!blob) throw new Error('Export PNG impossible.');
  return blob;
}

export async function exportAnnotatedPdfBlob(
  originalBlob: Blob,
  annotations: MargeAnnotation[],
): Promise<Blob> {
  const pdfDoc = await PDFDocument.load(await originalBlob.arrayBuffer());
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  // Check if any page requires permanent rasterized privacy redaction
  const redactedPages = new Set(
    annotations.filter((a) => a.type === 'redact').map((a) => a.page),
  );
  let pdfJsDoc: LoadedPdf | null = null;
  if (redactedPages.size > 0) {
    pdfJsDoc = await loadPdfFromBlob(originalBlob);
  }

  const totalPages = pdfDoc.getPageCount();
  for (let p = 1; p <= totalPages; p += 1) {
    const pageAnns = annotations.filter((a) => a.page === p);
    if (pageAnns.length === 0) continue;

    // If this page contains permanent privacy redactions, rasterize the page with opaque redaction boxes
    // so underlying text/pixels are physically destroyed and uncopyable!
    if (redactedPages.has(p) && pdfJsDoc) {
      const jsPage = await pdfJsDoc.getPage(p);
      const viewport = jsPage.getViewport({ scale: 2 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await jsPage.render({ canvas, canvasContext: ctx, viewport }).promise;
        await drawAnnotationsOn2DContext(ctx, canvas.width, canvas.height, pageAnns);

        const pngDataUrl = canvas.toDataURL('image/png');
        const pngBytes = await (await fetch(pngDataUrl)).arrayBuffer();
        const embeddedPng = await pdfDoc.embedPng(pngBytes);

        const originalPage = pdfDoc.getPage(p - 1);
        const { width, height } = originalPage.getSize();
        pdfDoc.removePage(p - 1);
        const flattenedPage = pdfDoc.insertPage(p - 1, [width, height]);
        flattenedPage.drawImage(embeddedPng, { x: 0, y: 0, width, height });
      }
      continue;
    }

    // Vector annotation burning for non-redacted pages
    const page = pdfDoc.getPage(p - 1);
    const { width, height } = page.getSize();

    for (const ann of pageAnns) {
      if (ann.type === 'highlight') {
        const c = hexToRgb01(ann.color);
        page.drawRectangle({
          x: ann.x * width,
          y: height - (ann.y + ann.h) * height,
          width: ann.w * width,
          height: ann.h * height,
          color: rgb(c.r, c.g, c.b),
          opacity: 0.34,
        });
      } else if (ann.type === 'draw' && ann.points.length > 1) {
        const c = hexToRgb01(ann.color);
        for (let i = 1; i < ann.points.length; i += 1) {
          const prev = ann.points[i - 1];
          const curr = ann.points[i];
          page.drawLine({
            start: { x: prev.x * width, y: height - prev.y * height },
            end: { x: curr.x * width, y: height - curr.y * height },
            thickness: Math.max(1.2, ann.strokeWidth * 0.65),
            color: rgb(c.r, c.g, c.b),
          });
        }
      } else if (ann.type === 'text') {
        const c = hexToRgb01(ann.color);
        const size = Math.max(9, ann.fontSize * height);
        const lines = sanitizePdfWinAnsi(ann.text).split('\n');
        lines.forEach((line, idx) => {
          page.drawText(line, {
            x: ann.x * width,
            y: height - ann.y * height - size * (idx + 1),
            size,
            font,
            color: rgb(c.r, c.g, c.b),
          });
        });
      } else if (ann.type === 'stamp') {
        const c = hexToRgb01(ann.color);
        const sx = ann.x * width;
        const sy = height - (ann.y + ann.h) * height;
        const sw = ann.w * width;
        const sh = ann.h * height;
        if (ann.variant === 'check') {
          page.drawLine({
            start: { x: sx + sw * 0.18, y: sy + sh * 0.45 },
            end: { x: sx + sw * 0.42, y: sy + sh * 0.2 },
            thickness: 2,
            color: rgb(c.r, c.g, c.b),
          });
          page.drawLine({
            start: { x: sx + sw * 0.42, y: sy + sh * 0.2 },
            end: { x: sx + sw * 0.85, y: sy + sh * 0.78 },
            thickness: 2,
            color: rgb(c.r, c.g, c.b),
          });
        } else {
          page.drawRectangle({
            x: sx,
            y: sy,
            width: sw,
            height: sh,
            borderColor: rgb(c.r, c.g, c.b),
            borderWidth: 1.4,
          });
          const labelText = sanitizePdfWinAnsi(ann.label);
          const fontSize = Math.max(8, sh * 0.44);
          const textWidth = boldFont.widthOfTextAtSize(labelText, fontSize);
          page.drawText(labelText, {
            x: sx + (sw - textWidth) / 2,
            y: sy + (sh - fontSize) / 2 + 1,
            size: fontSize,
            font: boldFont,
            color: rgb(c.r, c.g, c.b),
          });
        }
      } else if (ann.type === 'signature') {
        try {
          const pngBytes = await (await fetch(ann.dataUrl)).arrayBuffer();
          const pngImg = await pdfDoc.embedPng(pngBytes);
          page.drawImage(pngImg, {
            x: ann.x * width,
            y: height - (ann.y + ann.h) * height,
            width: ann.w * width,
            height: ann.h * height,
          });
        } catch {
          // Skip invalid signature image safely
        }
      }
    }
  }

  if (pdfJsDoc) {
    await disposePdf(pdfJsDoc);
  }

  const outBytes = await pdfDoc.save();
  return new Blob([outBytes as BlobPart], { type: 'application/pdf' });
}

export function buildReadingSheetMarkdown(
  doc: MargeDocument,
  annotations: MargeAnnotation[],
): string {
  const lines: string[] = [
    `# Fiche de lecture — ${doc.title}`,
    '',
    `- **Pages** : ${doc.pageCount}`,
    `- **Dernière page lue** : ${doc.lastPage}`,
    `- **Exporté depuis Marge** : ${new Date().toLocaleDateString('fr-FR')}`,
    '',
  ];

  if (doc.readingNote.trim()) {
    lines.push('## Synthèse personnelle', '', doc.readingNote.trim(), '');
  }

  const byPage = new Map<number, MargeAnnotation[]>();
  for (const ann of annotations) {
    if (!byPage.has(ann.page)) byPage.set(ann.page, []);
    byPage.get(ann.page)!.push(ann);
  }

  const sortedPages = Array.from(byPage.keys()).sort((a, b) => a - b);
  if (sortedPages.length > 0) {
    lines.push('## Annotations par page', '');
    for (const p of sortedPages) {
      lines.push(`### Page ${p}`, '');
      for (const ann of byPage.get(p)!) {
        if (ann.type === 'highlight') {
          lines.push(`- **Surlignage**${ann.note ? ` : ${ann.note}` : ' (zone repérée)'}`);
        } else if (ann.type === 'note') {
          lines.push(`- **Note** : ${ann.text}`);
        } else if (ann.type === 'text') {
          lines.push(`- **Texte ajouté** : ${ann.text}`);
        } else if (ann.type === 'stamp') {
          lines.push(`- **Tampon** : ${ann.label}`);
        } else if (ann.type === 'signature') {
          lines.push(`- **Signature** : ${ann.label}`);
        } else if (ann.type === 'redact') {
          lines.push(`- **Zone caviardée** (masquage vie privée)`);
        }
      }
      lines.push('');
    }
  }

  return lines.join('\n');
}

export async function createSamplePdfBlob(): Promise<Blob> {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Page 1 — Contrat & présentation
  const p1 = pdf.addPage([595, 842]);
  p1.drawText('SKOUAR · DOCUMENT DE DEMONSTRATION', {
    x: 56,
    y: 778,
    size: 10,
    font: bold,
    color: rgb(0.09, 0.42, 0.37),
  });
  p1.drawText('Convention de mise a disposition & Guide Marge', {
    x: 56,
    y: 742,
    size: 20,
    font: bold,
    color: rgb(0.08, 0.13, 0.12),
  });
  p1.drawLine({
    start: { x: 56, y: 726 },
    end: { x: 539, y: 726 },
    thickness: 1,
    color: rgb(0.85, 0.84, 0.8),
  });

  const p1Body = [
    'Article 1 — Objet du document',
    'Ce PDF de trois pages permet de tester immediatement toutes les fonctions de Marge :',
    'lecture fluide, recherche plein texte, surlignage, carnet de notes, caviardage',
    'definitif, tampons administratifs express et signature manuscrite locale.',
    '',
    'Article 2 — Coordonnees sensibles (zone idéale pour tester le Caviardage)',
    'Titulaire : Camille Laurent',
    'IBAN de demonstration : FR76 3000 6000 0112 3456 7890 189',
    'Numero dossier interne : SK-2026-88412-CONFIDENTIEL',
    '',
    'Article 3 — Confidentialite locale',
    'Aucun fichier ne quitte votre appareil. Lorsque vous exportez un PDF caviarde,',
    'les informations masquees sont definitivement aplaties et ne peuvent plus etre',
    'selectionnees ni copiees par le destinataire.',
  ];
  let y1 = 690;
  for (const line of p1Body) {
    const isHeading = line.startsWith('Article ');
    p1.drawText(line, {
      x: 56,
      y: y1,
      size: isHeading ? 12.5 : 10.5,
      font: isHeading ? bold : font,
      color: isHeading ? rgb(0.08, 0.13, 0.12) : rgb(0.24, 0.28, 0.27),
    });
    y1 -= isHeading ? 22 : 18;
  }

  // Page 2 — Clauses & checklist
  const p2 = pdf.addPage([595, 842]);
  p2.drawText('Page 2 — Points de verification & Lecture attentive', {
    x: 56,
    y: 760,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.13, 0.12),
  });
  const p2Body = [
    'Testez la Regle de lecture (Focus) pour parcourir ce paragraphe sans perdre votre',
    'ligne, ou utilisez le surligneur pour alimenter automatiquement le Carnet de Marge.',
    '',
    'Liste des pieces habituellement reunies dans un dossier administratif :',
    '[  ]  Piece d identite valide (recto / verso)',
    '[  ]  Justificatif de domicile de moins de 3 mois',
    '[  ]  Attestation d assurance ou rib masque',
    '[  ]  Contrat signe avec mention "Lu et approuve" et date du jour',
    '',
    'Astuce : utilisez la trousse Administratif express pour cocher les cases ci-dessus',
    'et poser la date du jour en un seul clic.',
  ];
  let y2 = 716;
  for (const line of p2Body) {
    p2.drawText(line, {
      x: 56,
      y: y2,
      size: 11,
      font,
      color: rgb(0.2, 0.24, 0.23),
    });
    y2 -= 22;
  }

  // Page 3 — Bloc de signature
  const p3 = pdf.addPage([595, 842]);
  p3.drawText('Page 3 — Validation et signature', {
    x: 56,
    y: 760,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.13, 0.12),
  });
  p3.drawText('Fait a : _______________________    Le : ___________________', {
    x: 56,
    y: 690,
    size: 11.5,
    font,
    color: rgb(0.18, 0.22, 0.21),
  });
  p3.drawRectangle({
    x: 56,
    y: 520,
    width: 230,
    height: 120,
    borderColor: rgb(0.75, 0.74, 0.7),
    borderWidth: 1,
  });
  p3.drawText('Mention & Signature', {
    x: 68,
    y: 620,
    size: 9.5,
    font: bold,
    color: rgb(0.45, 0.48, 0.47),
  });
  p3.drawRectangle({
    x: 310,
    y: 520,
    width: 230,
    height: 120,
    borderColor: rgb(0.75, 0.74, 0.7),
    borderWidth: 1,
  });
  p3.drawText('Paraphe', {
    x: 322,
    y: 620,
    size: 9.5,
    font: bold,
    color: rgb(0.45, 0.48, 0.47),
  });

  const bytes = await pdf.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

// ---------------------------------------------------------------------------
// 5 Pro PDF Toolkit Engines (100% Local & Offline)
// ---------------------------------------------------------------------------

export interface WatermarkOptions {
  text: string;
  mode: 'diagonal' | 'tiled';
  opacity: number; // 0.08 .. 0.6
  colorHex: string;
  fontSize: number; // 14 .. 48
  includeDate: boolean;
}

export async function watermarkPdfBlob(
  originalBlob: Blob,
  options: WatermarkOptions,
): Promise<{ blob: Blob; pageCount: number }> {
  const pdfDoc = await PDFDocument.load(await originalBlob.arrayBuffer());
  const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const c = hexToRgb01(options.colorHex);
  const dateSuffix = options.includeDate ? ` — ${new Date().toLocaleDateString('fr-FR')}` : '';
  const rawLabel = `${options.text.trim() || 'COPIE CONFIDENTIELLE'}${dateSuffix}`;
  const safeText = sanitizePdfWinAnsi(rawLabel);

  const pages = pdfDoc.getPages();
  for (const page of pages) {
    const { width, height } = page.getSize();
    if (options.mode === 'diagonal') {
      const targetSize = Math.min(options.fontSize, Math.max(14, Math.floor(width / 16)));
      const textWidth = boldFont.widthOfTextAtSize(safeText, targetSize);
      const angleRad = (35 * Math.PI) / 180;
      const x = (width - textWidth * Math.cos(angleRad)) / 2;
      const y = (height - textWidth * Math.sin(angleRad)) / 2;
      page.drawText(safeText, {
        x,
        y,
        size: targetSize,
        font: boldFont,
        color: rgb(c.r, c.g, c.b),
        opacity: options.opacity,
        rotate: degrees(35),
      });
    } else {
      // Anti-tamper repeated pattern across entire page (FiligraneFacile-style)
      const tileFontSize = Math.max(10, Math.min(22, Math.round(options.fontSize * 0.58)));
      const textWidth = boldFont.widthOfTextAtSize(safeText, tileFontSize);
      const stepX = Math.max(170, textWidth + 56);
      const stepY = 125;
      let row = 0;
      for (let y = -height * 0.2; y < height * 1.2; y += stepY) {
        const offsetX = row % 2 === 0 ? 0 : stepX / 2;
        for (let x = -width * 0.4 + offsetX; x < width * 1.2; x += stepX) {
          page.drawText(safeText, {
            x,
            y,
            size: tileFontSize,
            font: boldFont,
            color: rgb(c.r, c.g, c.b),
            opacity: options.opacity,
            rotate: degrees(32),
          });
        }
        row += 1;
      }
    }
  }

  const outBytes = await pdfDoc.save();
  return {
    blob: new Blob([outBytes as BlobPart], { type: 'application/pdf' }),
    pageCount: pdfDoc.getPageCount(),
  };
}

export type CompressionPreset = 'light' | 'balanced' | 'high';

export async function compressPdfBlob(
  originalBlob: Blob,
  preset: CompressionPreset,
  onProgress?: (current: number, total: number) => void,
): Promise<{
  blob: Blob;
  pageCount: number;
  originalSize: number;
  compressedSize: number;
}> {
  const settings: Record<CompressionPreset, { scale: number; quality: number }> = {
    light: { scale: 1.05, quality: 0.52 },
    balanced: { scale: 1.4, quality: 0.72 },
    high: { scale: 1.85, quality: 0.85 },
  };
  const cfg = settings[preset];

  const sourcePdf = await loadPdfFromBlob(originalBlob);
  const outDoc = await PDFDocument.create();
  const total = sourcePdf.numPages;

  try {
    for (let p = 1; p <= total; p += 1) {
      onProgress?.(p, total);
      const page = await sourcePdf.getPage(p);
      const baseVp = page.getViewport({ scale: 1 });
      const renderVp = page.getViewport({ scale: cfg.scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderVp.width));
      canvas.height = Math.max(1, Math.floor(renderVp.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: renderVp }).promise;

      const jpegBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', cfg.quality),
      );
      if (!jpegBlob) continue;

      const jpegBytes = await jpegBlob.arrayBuffer();
      const embedded = await outDoc.embedJpg(jpegBytes);
      const newPage = outDoc.addPage([baseVp.width, baseVp.height]);
      newPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: baseVp.width,
        height: baseVp.height,
      });
    }
  } finally {
    await disposePdf(sourcePdf);
  }

  const outBytes = await outDoc.save({ useObjectStreams: true });
  const resultBlob = new Blob([outBytes as BlobPart], { type: 'application/pdf' });
  return {
    blob: resultBlob,
    pageCount: outDoc.getPageCount(),
    originalSize: originalBlob.size,
    compressedSize: resultBlob.size,
  };
}

export interface ImageToPdfInput {
  file: File;
  rotation: number; // 0 | 90 | 180 | 270
}

export interface ImagesToPdfOptions {
  pageFormat: 'a4-portrait' | 'a4-landscape' | 'fit';
  margin: 'none' | 'normal' | 'large';
}

async function renderImageToJpegBytes(
  file: File,
  rotation: number,
): Promise<{ bytes: ArrayBuffer; width: number; height: number }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Image illisible : ${file.name}`));
      el.src = objectUrl;
    });

    const rad = ((rotation % 360) * Math.PI) / 180;
    const swapped = rotation % 180 !== 0;
    const maxDim = 2200;
    const rawW = img.naturalWidth || img.width;
    const rawH = img.naturalHeight || img.height;
    const ratio = Math.min(1, maxDim / Math.max(rawW, rawH, 1));
    const drawW = Math.max(1, Math.round(rawW * ratio));
    const drawH = Math.max(1, Math.round(rawH * ratio));

    const canvas = document.createElement('canvas');
    canvas.width = swapped ? drawH : drawW;
    canvas.height = swapped ? drawW : drawH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Contexte graphique indisponible.');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9),
    );
    if (!jpegBlob) throw new Error('Conversion image impossible.');
    return {
      bytes: await jpegBlob.arrayBuffer(),
      width: canvas.width,
      height: canvas.height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function imagesToPdfBlob(
  items: ImageToPdfInput[],
  options: ImagesToPdfOptions,
): Promise<{ blob: Blob; pageCount: number }> {
  const pdfDoc = await PDFDocument.create();
  const marginMap: Record<ImagesToPdfOptions['margin'], number> = {
    none: 0,
    normal: 28,
    large: 54,
  };
  const margin = marginMap[options.margin];

  for (const item of items) {
    const rendered = await renderImageToJpegBytes(item.file, item.rotation);
    const embedded = await pdfDoc.embedJpg(rendered.bytes);

    let pageW = 595.28;
    let pageH = 841.89;
    if (options.pageFormat === 'a4-landscape') {
      pageW = 841.89;
      pageH = 595.28;
    } else if (options.pageFormat === 'fit') {
      const fitScale = 595.28 / Math.max(rendered.width, 1);
      pageW = rendered.width * fitScale + margin * 2;
      pageH = rendered.height * fitScale + margin * 2;
    }

    const page = pdfDoc.addPage([pageW, pageH]);
    const availW = Math.max(20, pageW - margin * 2);
    const availH = Math.max(20, pageH - margin * 2);
    const scale = Math.min(availW / rendered.width, availH / rendered.height);
    const imgW = rendered.width * scale;
    const imgH = rendered.height * scale;

    page.drawImage(embedded, {
      x: (pageW - imgW) / 2,
      y: (pageH - imgH) / 2,
      width: imgW,
      height: imgH,
    });
  }

  const outBytes = await pdfDoc.save();
  return {
    blob: new Blob([outBytes as BlobPart], { type: 'application/pdf' }),
    pageCount: pdfDoc.getPageCount(),
  };
}

export interface SplitPlanItem {
  label: string;
  pageIndices: number[]; // 0-indexed
}

export function parseSplitRanges(raw: string, totalPages: number): SplitPlanItem[] {
  const tokens = raw
    .split(/[,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const plans: SplitPlanItem[] = [];

  for (const token of tokens) {
    const match = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(token);
    if (!match) continue;
    const start = Math.max(1, Math.min(totalPages, Number(match[1])));
    const end = match[2] ? Math.max(1, Math.min(totalPages, Number(match[2]))) : start;
    const lo = Math.min(start, end);
    const hi = Math.max(start, end);
    const indices: number[] = [];
    for (let p = lo; p <= hi; p += 1) {
      indices.push(p - 1);
    }
    plans.push({
      label: lo === hi ? `page-${lo}` : `pages-${lo}-${hi}`,
      pageIndices: indices,
    });
  }
  return plans;
}

export function buildChunkSplitPlan(totalPages: number, chunkSize: number): SplitPlanItem[] {
  const step = Math.max(1, Math.floor(chunkSize));
  const plans: SplitPlanItem[] = [];
  for (let start = 0; start < totalPages; start += step) {
    const end = Math.min(totalPages, start + step);
    const indices: number[] = [];
    for (let i = start; i < end; i += 1) {
      indices.push(i);
    }
    plans.push({
      label:
        indices.length === 1
          ? `page-${start + 1}`
          : `pages-${start + 1}-${end}`,
      pageIndices: indices,
    });
  }
  return plans;
}

export async function splitPdfByPlan(
  originalBlob: Blob,
  plan: SplitPlanItem[],
): Promise<Array<{ label: string; blob: Blob; pageCount: number }>> {
  const srcDoc = await PDFDocument.load(await originalBlob.arrayBuffer());
  const outputs: Array<{ label: string; blob: Blob; pageCount: number }> = [];

  for (const part of plan) {
    if (part.pageIndices.length === 0) continue;
    const partDoc = await PDFDocument.create();
    const copied = await partDoc.copyPages(srcDoc, part.pageIndices);
    for (const p of copied) {
      partDoc.addPage(p);
    }
    const bytes = await partDoc.save();
    outputs.push({
      label: part.label,
      blob: new Blob([bytes as BlobPart], { type: 'application/pdf' }),
      pageCount: partDoc.getPageCount(),
    });
  }
  return outputs;
}

export async function packageSplitPdfsAsZip(
  parts: Array<{ label: string; blob: Blob }>,
  baseTitle: string,
): Promise<Blob> {
  const zip = new JSZip();
  const cleanBase = baseTitle.replace(/\.pdf$/i, '').replace(/[^\w\-À-ÿ ]+/g, '_').trim() || 'document';
  for (const part of parts) {
    zip.file(`${cleanBase}-${part.label}.pdf`, part.blob);
  }
  return await zip.generateAsync({ type: 'blob' });
}

export interface PageNumberOptions {
  position: 'bottom-right' | 'bottom-center' | 'bottom-left' | 'top-right';
  format: 'n-of-total' | 'page-n' | 'n-only';
  startFromPage: number; // 1-indexed (e.g. 2 skips cover page)
  fontSize: number; // 9 .. 16
}

export async function numberPdfPagesBlob(
  originalBlob: Blob,
  options: PageNumberOptions,
): Promise<{ blob: Blob; pageCount: number }> {
  const pdfDoc = await PDFDocument.load(await originalBlob.arrayBuffer());
  const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const pages = pdfDoc.getPages();
  const total = pages.length;
  const startIdx = Math.max(1, Math.min(total, options.startFromPage));

  pages.forEach((page, idx) => {
    const pageNum = idx + 1;
    if (pageNum < startIdx) return;

    const { width, height } = page.getSize();
    const label =
      options.format === 'n-of-total'
        ? `${pageNum} / ${total}`
        : options.format === 'page-n'
          ? `Page ${pageNum}`
          : `${pageNum}`;
    const textWidth = font.widthOfTextAtSize(label, options.fontSize);
    const marginX = 32;
    const marginY = 22;

    let x = width - marginX - textWidth;
    let y = marginY;
    if (options.position === 'bottom-center') {
      x = (width - textWidth) / 2;
      y = marginY;
    } else if (options.position === 'bottom-left') {
      x = marginX;
      y = marginY;
    } else if (options.position === 'top-right') {
      x = width - marginX - textWidth;
      y = height - marginY - options.fontSize;
    }

    page.drawText(label, {
      x,
      y,
      size: options.fontSize,
      font,
      color: rgb(0.25, 0.28, 0.27),
    });
  });

  const outBytes = await pdfDoc.save();
  return {
    blob: new Blob([outBytes as BlobPart], { type: 'application/pdf' }),
    pageCount: total,
  };
}
