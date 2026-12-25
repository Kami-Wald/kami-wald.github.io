import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { resolveSkouarFont, SKOUAR_GOOGLE_FONTS_HREF } from '../../core/fonts';
import type { PlumeNovel, PlumePageLayout } from './types';

function sanitizeWinAnsi(text: string): string {
  return text
    .replace(/\u00A0/g, ' ')
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/«/g, '<<')
    .replace(/»/g, '>>')
    .replace(/…/g, '...')
    .replace(/—/g, '-')
    .replace(/–/g, '-')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/•/g, '-')
    .replace(/[^\x20-\xFF]/g, ' ');
}

interface ParsedBlock {
  kind: 'h1' | 'h2' | 'h3' | 'quote' | 'list' | 'hr' | 'pagebreak' | 'p';
  text: string;
}

function parseHtmlToBlocks(html: string): ParsedBlock[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html || '<p></p>', 'text/html');
  const blocks: ParsedBlock[] = [];

  const pushText = (kind: ParsedBlock['kind'], text: string) => {
    const clean = text.replace(/\u00A0/g, ' ').replace(/\s+/g, ' ').trim();
    if (clean || kind === 'hr' || kind === 'pagebreak') {
      blocks.push({ kind, text: clean });
    }
  };

  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const val = (node.textContent ?? '').trim();
      if (val) pushText('p', val);
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (el.getAttribute('data-plume-page-break') === 'true') {
      pushText('pagebreak', '');
      return;
    }

    if (tag === 'h1') {
      pushText('h1', el.textContent ?? '');
    } else if (tag === 'h2') {
      pushText('h2', el.textContent ?? '');
    } else if (tag === 'h3' || tag === 'h4') {
      pushText('h3', el.textContent ?? '');
    } else if (tag === 'blockquote') {
      pushText('quote', el.textContent ?? '');
    } else if (tag === 'hr') {
      pushText('hr', '');
    } else if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(el.children).filter((c) => c.tagName.toLowerCase() === 'li');
      items.forEach((li, idx) => {
        const prefix = tag === 'ol' ? `${idx + 1}. ` : '- ';
        pushText('list', `${prefix}${(li.textContent ?? '').trim()}`);
      });
    } else if (tag === 'table') {
      const rows = Array.from(el.querySelectorAll('tr'));
      rows.forEach((tr) => {
        const cells = Array.from(tr.querySelectorAll('th, td')).map((c) =>
          (c.textContent ?? '').trim(),
        );
        if (cells.some(Boolean)) {
          pushText('p', cells.join('   |   '));
        }
      });
    } else if (tag === 'p' || tag === 'div') {
      const hasBlockChildren = Array.from(el.children).some((c) =>
        ['p', 'div', 'h1', 'h2', 'h3', 'ul', 'ol', 'blockquote', 'table', 'hr'].includes(
          c.tagName.toLowerCase(),
        ),
      );
      if (hasBlockChildren) {
        Array.from(el.childNodes).forEach(walk);
      } else {
        // Respect <br> inside a paragraph
        const rawLines = el.innerHTML
          .split(/<br\s*\/?>/i)
          .map((frag) => {
            const tmp = document.createElement('div');
            tmp.innerHTML = frag;
            return (tmp.textContent ?? '').trim();
          });
        rawLines.forEach((line) => pushText('p', line));
      }
    } else {
      Array.from(el.childNodes).forEach(walk);
    }
  };

  Array.from(doc.body.childNodes).forEach(walk);
  return blocks;
}

function wrapTextLines(
  text: string,
  font: PDFFont,
  fontSize: number,
  maxWidth: number,
): string[] {
  const safe = sanitizeWinAnsi(text);
  const words = safe.split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];

  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i += 1) {
    const candidate = `${current} ${words[i]}`;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

async function resolvePdfFonts(
  pdfDoc: PDFDocument,
  family: PlumePageLayout['fontFamily'],
): Promise<{ regular: PDFFont; bold: PDFFont; italic: PDFFont }> {
  const resolved = resolveSkouarFont(family);
  if (resolved.pdfFallback === 'serif') {
    return {
      regular: await pdfDoc.embedFont(StandardFonts.TimesRoman),
      bold: await pdfDoc.embedFont(StandardFonts.TimesRomanBold),
      italic: await pdfDoc.embedFont(StandardFonts.TimesRomanItalic),
    };
  }
  if (resolved.pdfFallback === 'mono') {
    return {
      regular: await pdfDoc.embedFont(StandardFonts.Courier),
      bold: await pdfDoc.embedFont(StandardFonts.CourierBold),
      italic: await pdfDoc.embedFont(StandardFonts.CourierOblique),
    };
  }
  return {
    regular: await pdfDoc.embedFont(StandardFonts.Helvetica),
    bold: await pdfDoc.embedFont(StandardFonts.HelveticaBold),
    italic: await pdfDoc.embedFont(StandardFonts.HelveticaOblique),
  };
}

function resolveMarginPt(margins: PlumePageLayout['margins']): number {
  if (margins === 'narrow') return 42;
  if (margins === 'wide') return 82;
  return 60;
}

function drawBlocksFlow(params: {
  pdfDoc: PDFDocument;
  blocks: ParsedBlock[];
  fonts: { regular: PDFFont; bold: PDFFont; italic: PDFFont };
  layout: PlumePageLayout;
  runningHeader?: string;
  initialPage?: PDFPage;
  startY?: number;
}): void {
  const { pdfDoc, blocks, fonts, layout, runningHeader } = params;
  const pageW = 595.28;
  const pageH = 841.89;
  const marginX = resolveMarginPt(layout.margins);
  const marginTop = 64;
  const marginBottom = 56;
  const contentW = pageW - marginX * 2;
  const bodySize = Math.max(9.5, Math.min(14, layout.fontSize * 0.72));

  let page = params.initialPage ?? pdfDoc.addPage([pageW, pageH]);
  let y = params.startY ?? pageH - marginTop;

  const newPage = () => {
    page = pdfDoc.addPage([pageW, pageH]);
    y = pageH - marginTop;
    if (runningHeader) {
      const safeHeader = sanitizeWinAnsi(runningHeader);
      page.drawText(safeHeader, {
        x: marginX,
        y: pageH - 34,
        size: 8.5,
        font: fonts.italic,
        color: rgb(0.45, 0.48, 0.47),
      });
    }
  };

  for (const block of blocks) {
    if (block.kind === 'pagebreak') {
      newPage();
      continue;
    }
    if (block.kind === 'hr') {
      if (y - 20 < marginBottom) newPage();
      y -= 8;
      page.drawLine({
        start: { x: marginX, y },
        end: { x: pageW - marginX, y },
        thickness: 0.75,
        color: rgb(0.8, 0.79, 0.75),
      });
      y -= 14;
      continue;
    }

    const isH1 = block.kind === 'h1';
    const isH2 = block.kind === 'h2';
    const isH3 = block.kind === 'h3';
    const isQuote = block.kind === 'quote';
    const isList = block.kind === 'list';

    const font = isH1 || isH2 || isH3 ? fonts.bold : isQuote ? fonts.italic : fonts.regular;
    const size = isH1
      ? bodySize * 1.65
      : isH2
        ? bodySize * 1.32
        : isH3
          ? bodySize * 1.12
          : bodySize;
    const leading = size * Math.max(1.35, layout.lineHeight * 0.88);
    const indent = isQuote ? 18 : isList ? 14 : 0;
    const lines = wrapTextLines(block.text, font, size, contentW - indent);

    if (isH1 || isH2) {
      y -= 8;
    }

    const quoteStartY = y;
    for (const line of lines) {
      if (y - leading < marginBottom) {
        newPage();
      }
      page.drawText(line, {
        x: marginX + indent,
        y: y - size,
        size,
        font,
        color: isQuote
          ? rgb(0.32, 0.36, 0.35)
          : isH1 || isH2 || isH3
            ? rgb(0.08, 0.13, 0.12)
            : rgb(0.16, 0.19, 0.18),
      });
      y -= leading;
    }

    if (isQuote && quoteStartY > y) {
      page.drawLine({
        start: { x: marginX + 6, y: quoteStartY - 2 },
        end: { x: marginX + 6, y: y + 4 },
        thickness: 2,
        color: rgb(0.09, 0.42, 0.37),
      });
    }

    y -= isH1 ? 10 : isH2 ? 7 : isList ? 3 : 8;
  }
}

function addConfiguredPageNumbers(
  pdfDoc: PDFDocument,
  font: PDFFont,
  layout: PlumePageLayout,
  skipFirstPage = false,
): void {
  const position = layout.pageNumbers ?? 'bottom-center';
  if (position === 'none') return;
  const format = layout.pageNumberFormat ?? 'of-total';
  const marginX = resolveMarginPt(layout.margins);

  const pages = pdfDoc.getPages();
  const total = pages.length;
  pages.forEach((p, idx) => {
    if (skipFirstPage && idx === 0) return;
    const num = idx + 1;
    const label =
      format === 'simple'
        ? `${num}`
        : format === 'page-label'
          ? `Page ${num}`
          : `${num} / ${total}`;
    const w = font.widthOfTextAtSize(label, 9);
    const { width, height } = p.getSize();
    const x =
      position === 'bottom-center'
        ? (width - w) / 2
        : width - marginX - w;
    const y = position === 'top-right' ? height - 34 : 26;
    p.drawText(label, {
      x,
      y,
      size: 9,
      font,
      color: rgb(0.45, 0.48, 0.47),
    });
  });
}

export async function exportDocumentPdfBlob(
  title: string,
  html: string,
  layout: PlumePageLayout,
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const fonts = await resolvePdfFonts(pdfDoc, layout.fontFamily);
  const blocks = parseHtmlToBlocks(html);

  drawBlocksFlow({
    pdfDoc,
    blocks: blocks.length > 0 ? blocks : [{ kind: 'p', text: '' }],
    fonts,
    layout,
    runningHeader: title,
  });

  addConfiguredPageNumbers(pdfDoc, fonts.regular, layout, false);
  const bytes = await pdfDoc.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

export async function exportNovelPdfBlob(novel: PlumeNovel): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const fonts = await resolvePdfFonts(pdfDoc, novel.layout.fontFamily);
  const pageW = 595.28;
  const pageH = 841.89;
  const marginX = resolveMarginPt(novel.layout.margins);

  // 1. Title Page
  const cover = pdfDoc.addPage([pageW, pageH]);
  const titleLines = wrapTextLines(novel.title || 'Manuscrit', fonts.bold, 28, pageW - 120);
  let ty = 560;
  for (const line of titleLines) {
    const w = fonts.bold.widthOfTextAtSize(line, 28);
    cover.drawText(line, {
      x: (pageW - w) / 2,
      y: ty,
      size: 28,
      font: fonts.bold,
      color: rgb(0.08, 0.13, 0.12),
    });
    ty -= 36;
  }

  if (novel.subtitle.trim()) {
    const subLines = wrapTextLines(novel.subtitle.trim(), fonts.italic, 14, pageW - 140);
    ty -= 12;
    for (const line of subLines) {
      const w = fonts.italic.widthOfTextAtSize(line, 14);
      cover.drawText(line, {
        x: (pageW - w) / 2,
        y: ty,
        size: 14,
        font: fonts.italic,
        color: rgb(0.35, 0.38, 0.37),
      });
      ty -= 20;
    }
  }

  if (novel.author.trim()) {
    const safeAuthor = sanitizeWinAnsi(novel.author.trim());
    const aw = fonts.regular.widthOfTextAtSize(safeAuthor, 13);
    cover.drawText(safeAuthor, {
      x: (pageW - aw) / 2,
      y: 220,
      size: 13,
      font: fonts.regular,
      color: rgb(0.2, 0.24, 0.23),
    });
  }

  // 2. Table of Contents
  const tocPage = pdfDoc.addPage([pageW, pageH]);
  tocPage.drawText('Sommaire', {
    x: marginX,
    y: pageH - 80,
    size: 18,
    font: fonts.bold,
    color: rgb(0.08, 0.13, 0.12),
  });
  let tocY = pageH - 120;
  novel.chapters.forEach((ch, idx) => {
    if (tocY < 60) return;
    const label = sanitizeWinAnsi(
      `${idx + 1}. ${ch.partTitle ? `${ch.partTitle} — ` : ''}${ch.title}`,
    );
    tocPage.drawText(label, {
      x: marginX,
      y: tocY,
      size: 11,
      font: fonts.regular,
      color: rgb(0.2, 0.24, 0.23),
    });
    tocY -= 22;
  });

  // 3. Chapters (each starting on a fresh page)
  for (const chapter of novel.chapters) {
    const chPage = pdfDoc.addPage([pageW, pageH]);
    let cursorY = pageH - 90;

    if (chapter.partTitle.trim()) {
      const safePart = sanitizeWinAnsi(chapter.partTitle.trim().toUpperCase());
      chPage.drawText(safePart, {
        x: marginX,
        y: cursorY,
        size: 9.5,
        font: fonts.bold,
        color: rgb(0.09, 0.42, 0.37),
      });
      cursorY -= 24;
    }

    const chTitleLines = wrapTextLines(
      chapter.title || 'Chapitre',
      fonts.bold,
      19,
      pageW - marginX * 2,
    );
    for (const line of chTitleLines) {
      chPage.drawText(line, {
        x: marginX,
        y: cursorY,
        size: 19,
        font: fonts.bold,
        color: rgb(0.08, 0.13, 0.12),
      });
      cursorY -= 26;
    }
    cursorY -= 16;

    const blocks = parseHtmlToBlocks(chapter.html);
    drawBlocksFlow({
      pdfDoc,
      blocks,
      fonts,
      layout: novel.layout,
      runningHeader: `${novel.title} · ${chapter.title}`,
      initialPage: chPage,
      startY: cursorY,
    });
  }

  addConfiguredPageNumbers(pdfDoc, fonts.regular, novel.layout, true);
  const bytes = await pdfDoc.save();
  return new Blob([bytes as BlobPart], { type: 'application/pdf' });
}

export function exportStandaloneHtml(
  title: string,
  html: string,
  layout: PlumePageLayout,
): string {
  const fontCss = resolveSkouarFont(layout.fontFamily).cssFamily;
  const maxWidth =
    layout.margins === 'narrow' ? '780px' : layout.margins === 'wide' ? '580px' : '680px';

  return `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <title>${title.replace(/</g, '&lt;')}</title>
  <link rel="stylesheet" href="${SKOUAR_GOOGLE_FONTS_HREF}" />
  <style>
    body { margin: 0; padding: 48px 24px; background: #F6F6F3; color: #15221E; font-family: ${fontCss}; font-size: ${layout.fontSize}px; line-height: ${layout.lineHeight}; }
    article { max-width: ${maxWidth}; margin: 0 auto; background: #FFFFFF; padding: 56px 64px; border: 1px solid #E0DDD4; }
    h1, h2, h3 { line-height: 1.25; margin-top: 1.5em; }
    blockquote { border-left: 3px solid #176B5E; margin: 1.2em 0; padding-left: 1em; color: #4A5552; font-style: italic; }
    table { border-collapse: collapse; width: 100%; margin: 1em 0; }
    th, td { border: 1px solid #D0CCC2; padding: 8px 10px; text-align: left; }
    img { max-width: 100%; height: auto; }
    [data-plume-page-break="true"] { page-break-before: always; break-before: page; border: none; height: 0; margin: 0; overflow: hidden; }
    @media print { body { background: #fff; padding: 0; } article { border: none; padding: 0; max-width: 100%; } }
  </style>
</head>
<body>
  <article>${html}</article>
</body>
</html>`;
}

export function exportWordCompatibleDocBlob(
  title: string,
  html: string,
  layout: PlumePageLayout,
): Blob {
  const fontDef = resolveSkouarFont(layout.fontFamily);
  const docHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head><meta charset="utf-8"><title>${title.replace(/</g, '&lt;')}</title>
<style>body{font-family:${fontDef.cssFamily};font-size:${layout.fontSize}px;line-height:${layout.lineHeight};} blockquote{border-left:3px solid #176B5E;padding-left:10pt;color:#444;font-style:italic;} table{border-collapse:collapse;width:100%;} td,th{border:1px solid #bbb;padding:6pt;} [data-plume-page-break="true"]{page-break-before:always;}</style>
</head><body>${html}</body></html>`;
  return new Blob(['\ufeff', docHtml], { type: 'application/msword;charset=utf-8' });
}

export function htmlToMarkdown(html: string): string {
  const blocks = parseHtmlToBlocks(html);
  const lines: string[] = [];
  for (const b of blocks) {
    if (b.kind === 'h1') lines.push(`# ${b.text}`, '');
    else if (b.kind === 'h2') lines.push(`## ${b.text}`, '');
    else if (b.kind === 'h3') lines.push(`### ${b.text}`, '');
    else if (b.kind === 'quote') lines.push(`> ${b.text}`, '');
    else if (b.kind === 'hr') lines.push('---', '');
    else if (b.kind === 'list') lines.push(b.text);
    else lines.push(b.text, '');
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function novelToMarkdown(novel: PlumeNovel): string {
  const parts: string[] = [`# ${novel.title}`];
  if (novel.subtitle.trim()) parts.push(`*${novel.subtitle.trim()}*`);
  if (novel.author.trim()) parts.push(`Par ${novel.author.trim()}`);
  parts.push('');
  for (const ch of novel.chapters) {
    parts.push('---', '');
    if (ch.partTitle.trim()) parts.push(`### ${ch.partTitle.trim()}`);
    parts.push(`## ${ch.title}`, '', htmlToMarkdown(ch.html), '');
  }
  return parts.join('\n');
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function importedTextToHtml(rawText: string, filename: string): string {
  const lower = filename.toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawText, 'text/html');
    doc
      .querySelectorAll('script, style, iframe, object, embed, form, meta, link, base, svg')
      .forEach((el) => el.remove());
    doc.body.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value.trim();
        if (name.startsWith('on') || name === 'srcdoc') {
          el.removeAttribute(attr.name);
        } else if (name === 'href' || name === 'src' || name === 'xlink:href') {
          const safeUrl =
            /^(https?:\/\/|mailto:|tel:|#|\/)/i.test(val) ||
            (name === 'src' && /^data:image\/(png|jpeg|jpg|webp|gif);base64,/i.test(val));
          if (!safeUrl) {
            el.removeAttribute(attr.name);
          }
        }
      }
    });
    return doc.body.innerHTML || '<p></p>';
  }

  // Markdown / Plain text conversion
  const lines = rawText.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  let inList = false;

  const closeList = () => {
    if (inList) {
      out.push('</ul>');
      inList = false;
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      closeList();
      continue;
    }
    if (/^---+$/.test(line)) {
      closeList();
      out.push('<hr>');
    } else if (line.startsWith('### ')) {
      closeList();
      out.push(`<h3>${escapeHtml(line.slice(4))}</h3>`);
    } else if (line.startsWith('## ')) {
      closeList();
      out.push(`<h2>${escapeHtml(line.slice(3))}</h2>`);
    } else if (line.startsWith('# ')) {
      closeList();
      out.push(`<h1>${escapeHtml(line.slice(2))}</h1>`);
    } else if (line.startsWith('> ')) {
      closeList();
      out.push(`<blockquote>${escapeHtml(line.slice(2))}</blockquote>`);
    } else if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push('<ul>');
        inList = true;
      }
      out.push(`<li>${escapeHtml(line.replace(/^[-*]\s+/, ''))}</li>`);
    } else {
      closeList();
      const formatted = escapeHtml(line)
        .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
        .replace(/\*(.+?)\*/g, '<em>$1</em>');
      out.push(`<p>${formatted}</p>`);
    }
  }
  closeList();
  return out.length > 0 ? out.join('') : '<p></p>';
}
