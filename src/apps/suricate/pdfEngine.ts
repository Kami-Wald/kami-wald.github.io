import { PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage, type RGB } from 'pdf-lib';
import { formatPetAge, formatPetWeight, formatSpeciesCountsSentence } from './storage';
import {
  CARE_EVENT_LABELS,
  getSpeciesLabel,
  OBSERVATION_CATEGORY_LABELS,
  type EmergencyKitConfig,
  type EmergencyKitFont,
  type EmergencyKitPicto,
  type PetProfile,
} from './types';

function hexToRgb(hex: string): RGB {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const num = Number.parseInt(full, 16);
  if (Number.isNaN(num)) return rgb(0.76, 0.35, 0.25);
  return rgb(((num >> 16) & 255) / 255, ((num >> 8) & 255) / 255, (num & 255) / 255);
}

/**
 * WinAnsi-safe text normalizer so pdf-lib StandardFonts render French accents flawlessly
 * without throwing on rare unicode glyphs (smart dashes, non-breaking spaces, oe ligatures).
 */
function safePdfText(raw: string): string {
  return (raw ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0|\u202F/g, ' ')
    .replace(/œ/g, 'oe')
    .replace(/Œ/g, 'OE')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .trim();
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const clean = safePdfText(text);
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function embedFontPair(
  doc: PDFDocument,
  family: EmergencyKitFont,
): Promise<{ regular: PDFFont; bold: PDFFont }> {
  if (family === 'serif') {
    return {
      regular: await doc.embedFont(StandardFonts.TimesRoman),
      bold: await doc.embedFont(StandardFonts.TimesRomanBold),
    };
  }
  if (family === 'mono') {
    return {
      regular: await doc.embedFont(StandardFonts.Courier),
      bold: await doc.embedFont(StandardFonts.CourierBold),
    };
  }
  return {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
  };
}

/** Draws crisp geometric vector pictograms directly onto a PDF page (zero emoji dependency). */
function drawVectorPicto(
  page: PDFPage,
  picto: EmergencyKitPicto,
  cx: number,
  cy: number,
  size: number,
  color: RGB,
  bgColor: RGB,
) {
  if (picto === 'none') return;
  const r = size / 2;

  if (picto === 'paw') {
    // Main pad
    page.drawEllipse({ x: cx, y: cy - r * 0.22, xScale: r * 0.48, yScale: r * 0.36, color });
    // 4 toe pads
    page.drawCircle({ x: cx - r * 0.56, y: cy + r * 0.16, size: r * 0.19, color });
    page.drawCircle({ x: cx - r * 0.2, y: cy + r * 0.45, size: r * 0.2, color });
    page.drawCircle({ x: cx + r * 0.2, y: cy + r * 0.45, size: r * 0.2, color });
    page.drawCircle({ x: cx + r * 0.56, y: cy + r * 0.16, size: r * 0.19, color });
    return;
  }

  if (picto === 'shield') {
    // Badge circle + medical cross
    page.drawCircle({ x: cx, y: cy, size: r * 0.9, color });
    page.drawRectangle({
      x: cx - r * 0.16,
      y: cy - r * 0.48,
      width: r * 0.32,
      height: r * 0.96,
      color: bgColor,
    });
    page.drawRectangle({
      x: cx - r * 0.48,
      y: cy - r * 0.16,
      width: r * 0.96,
      height: r * 0.32,
      color: bgColor,
    });
    return;
  }

  if (picto === 'alert') {
    // Bold alert triangle with exclamation mark
    page.drawSvgPath(`M 0 ${-r * 0.9} L ${r * 0.92} ${r * 0.78} L ${-r * 0.92} ${r * 0.78} Z`, {
      x: cx,
      y: cy,
      color,
    });
    page.drawRectangle({
      x: cx - r * 0.1,
      y: cy - r * 0.12,
      width: r * 0.2,
      height: r * 0.54,
      color: bgColor,
    });
    page.drawCircle({ x: cx, y: cy - r * 0.42, size: r * 0.12, color: bgColor });
    return;
  }

  if (picto === 'home') {
    // House roof + base + heart/dot inside
    page.drawSvgPath(`M 0 ${-r * 0.9} L ${r * 0.95} 0 L ${-r * 0.95} 0 Z`, {
      x: cx,
      y: cy + r * 0.05,
      color,
    });
    page.drawRectangle({
      x: cx - r * 0.65,
      y: cy - r * 0.8,
      width: r * 1.3,
      height: r * 0.85,
      color,
    });
    page.drawCircle({ x: cx, y: cy - r * 0.38, size: r * 0.22, color: bgColor });
  }
}

async function tryEmbedDataUrlImage(doc: PDFDocument, dataUrl?: string) {
  if (!dataUrl) return null;
  try {
    const res = await fetch(dataUrl);
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (dataUrl.startsWith('data:image/png')) return await doc.embedPng(bytes);
    return await doc.embedJpg(bytes);
  } catch {
    return null;
  }
}

/**
 * Generates an A4 print-ready PDF containing:
 * - Top half: Customizable Apartment Door/Window Rescue Sign (3 layouts, custom color, font, vector picto)
 * - Bottom half: Two exact credit-card-sized Wallet Cards (85 x 54 mm = 240.9 x 153.1 pt) with dashed cut marks
 */
export async function buildEmergencyKitPdfBlob(config: EmergencyKitConfig): Promise<Blob> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 portrait
  const { regular, bold } = await embedFontPair(doc, config.fontFamily);

  const accent = hexToRgb(config.accentColor);
  const ink = rgb(0.11, 0.13, 0.15);
  const muted = rgb(0.38, 0.41, 0.44);
  const white = rgb(1, 1, 1);
  const softPaper = rgb(0.985, 0.98, 0.97);
  const borderGray = rgb(0.82, 0.82, 0.82);

  const animalSummary = safePdfText(formatSpeciesCountsSentence(config.speciesCounts));
  const homeTitle = safePdfText(config.homeTitle || 'ANIMAUX DANS CE LOGEMENT');
  const homeSub = safePdfText(
    config.homeSubtitle || 'En cas d’urgence ou d’incendie, merci de les secourir.',
  );
  const homeLoc = safePdfText(config.homeLocationNote);

  // =========================================================
  // 1. APARTMENT SIGN (Top Half: x=42, y=420, w=511, h=380)
  // =========================================================
  const sx = 42;
  const sy = 435;
  const sw = 511;
  const sh = 365;

  // Outer dashed cut guide
  page.drawRectangle({
    x: sx,
    y: sy,
    width: sw,
    height: sh,
    color: config.preset === 'atelier' ? softPaper : white,
    borderColor: borderGray,
    borderWidth: 1,
    borderDashArray: [5, 4],
  });

  if (config.layout === 'banner') {
    // Classic bold top banner
    const bh = 96;
    page.drawRectangle({ x: sx, y: sy + sh - bh, width: sw, height: bh, color: accent });

    const textStartX = config.picto === 'none' ? sx + 26 : sx + 96;
    if (config.picto !== 'none') {
      drawVectorPicto(page, config.picto, sx + 54, sy + sh - bh / 2, 48, white, accent);
    }

    const titleLines = wrapText(homeTitle, bold, 21, sw - (textStartX - sx) - 24);
    let ty = sy + sh - 38;
    for (const line of titleLines.slice(0, 2)) {
      page.drawText(line, { x: textStartX, y: ty, size: 21, font: bold, color: white });
      ty -= 26;
    }

    // Center content
    let y = sy + sh - bh - 34;
    const subLines = wrapText(homeSub, regular, 13, sw - 60);
    for (const line of subLines.slice(0, 2)) {
      const w = regular.widthOfTextAtSize(line, 13);
      page.drawText(line, { x: sx + (sw - w) / 2, y, size: 13, font: regular, color: muted });
      y -= 18;
    }

    // Highlight box with species counts
    const boxY = y - 62;
    page.drawRectangle({
      x: sx + 34,
      y: boxY,
      width: sw - 68,
      height: 54,
      color: rgb(0.96, 0.96, 0.96),
      borderColor: accent,
      borderWidth: 1.5,
    });
    const animalLines = wrapText(animalSummary.toUpperCase(), bold, 16, sw - 96);
    let ay = boxY + 32;
    if (animalLines.length === 1) ay = boxY + 21;
    for (const line of animalLines.slice(0, 2)) {
      const w = bold.widthOfTextAtSize(line, 16);
      page.drawText(line, { x: sx + (sw - w) / 2, y: ay, size: 16, font: bold, color: ink });
      ay -= 20;
    }

    let noteY = boxY - 26;
    if (homeLoc) {
      const locLines = wrapText(homeLoc, regular, 11.5, sw - 70);
      for (const line of locLines.slice(0, 3)) {
        const w = regular.widthOfTextAtSize(line, 11.5);
        page.drawText(line, { x: sx + (sw - w) / 2, y: noteY, size: 11.5, font: regular, color: ink });
        noteY -= 16;
      }
    }
  } else if (config.layout === 'sidebar') {
    // Left accent column + right information panel
    const sideW = 132;
    page.drawRectangle({ x: sx, y: sy, width: sideW, height: sh, color: accent });
    if (config.picto !== 'none') {
      drawVectorPicto(page, config.picto, sx + sideW / 2, sy + sh - 95, 62, white, accent);
    }
    const sideLabel = 'URGENCE';
    const slW = bold.widthOfTextAtSize(sideLabel, 13);
    page.drawText(sideLabel, {
      x: sx + (sideW - slW) / 2,
      y: sy + sh - 150,
      size: 13,
      font: bold,
      color: white,
    });

    const rx = sx + sideW + 26;
    const rw = sw - sideW - 50;
    let y = sy + sh - 52;
    for (const line of wrapText(homeTitle, bold, 21, rw).slice(0, 3)) {
      page.drawText(line, { x: rx, y, size: 21, font: bold, color: ink });
      y -= 26;
    }
    y -= 6;
    for (const line of wrapText(homeSub, regular, 12.5, rw).slice(0, 2)) {
      page.drawText(line, { x: rx, y, size: 12.5, font: regular, color: muted });
      y -= 18;
    }
    y -= 14;
    page.drawRectangle({ x: rx, y: y - 4, width: 42, height: 3, color: accent });
    y -= 28;
    for (const line of wrapText(animalSummary.toUpperCase(), bold, 16, rw).slice(0, 2)) {
      page.drawText(line, { x: rx, y, size: 16, font: bold, color: accent });
      y -= 22;
    }
    if (homeLoc) {
      y -= 10;
      for (const line of wrapText(homeLoc, regular, 11.5, rw).slice(0, 3)) {
        page.drawText(line, { x: rx, y, size: 11.5, font: regular, color: ink });
        y -= 16;
      }
    }
  } else {
    // Framed minimalist / Atelier poster style (blends beautifully into home decor)
    page.drawRectangle({
      x: sx + 16,
      y: sy + 16,
      width: sw - 32,
      height: sh - 32,
      borderColor: accent,
      borderWidth: 2,
    });

    let y = sy + sh - 62;
    if (config.picto !== 'none') {
      drawVectorPicto(page, config.picto, sx + sw / 2, y, 44, accent, softPaper);
      y -= 48;
    } else {
      y -= 10;
    }

    for (const line of wrapText(homeTitle, bold, 20, sw - 90).slice(0, 2)) {
      const w = bold.widthOfTextAtSize(line, 20);
      page.drawText(line, { x: sx + (sw - w) / 2, y, size: 20, font: bold, color: ink });
      y -= 26;
    }

    for (const line of wrapText(homeSub, regular, 12, sw - 100).slice(0, 2)) {
      const w = regular.widthOfTextAtSize(line, 12);
      page.drawText(line, { x: sx + (sw - w) / 2, y, size: 12, font: regular, color: muted });
      y -= 18;
    }

    y -= 10;
    page.drawLine({
      start: { x: sx + sw / 2 - 48, y },
      end: { x: sx + sw / 2 + 48, y },
      color: accent,
      thickness: 1.5,
    });
    y -= 28;

    for (const line of wrapText(animalSummary.toUpperCase(), bold, 16, sw - 96).slice(0, 2)) {
      const w = bold.widthOfTextAtSize(line, 16);
      page.drawText(line, { x: sx + (sw - w) / 2, y, size: 16, font: bold, color: accent });
      y -= 22;
    }

    if (homeLoc) {
      y -= 8;
      for (const line of wrapText(homeLoc, regular, 11, sw - 100).slice(0, 3)) {
        const w = regular.widthOfTextAtSize(line, 11);
        page.drawText(line, { x: sx + (sw - w) / 2, y, size: 11, font: regular, color: ink });
        y -= 15;
      }
    }
  }

  // Contact footer inside apartment sign
  if (config.contact1Name || config.contact1Phone) {
    const contactStr = safePdfText(
      `Contact de confiance : ${config.contact1Name || 'Proche'} - ${config.contact1Phone || ''}${config.contact1HasKeys ? ' (dispose des cles)' : ''}`,
    );
    const cLines = wrapText(contactStr, bold, 10, sw - 60);
    const cLine = cLines[0] ?? '';
    const cw = bold.widthOfTextAtSize(cLine, 10);
    page.drawText(cLine, {
      x: sx + (sw - cw) / 2,
      y: sy + 26,
      size: 10,
      font: bold,
      color: muted,
    });
  }

  // Cut instruction between top sign & wallet cards
  const sepText = safePdfText(
    '--- Decouper selon les pointilles · 2 cartes format portefeuille (85 x 54 mm) ci-dessous ---',
  );
  const sepW = regular.widthOfTextAtSize(sepText, 9);
  page.drawText(sepText, {
    x: (595.28 - sepW) / 2,
    y: 404,
    size: 9,
    font: regular,
    color: muted,
  });

  // =========================================================================
  // 2. TWO CREDIT-CARD WALLET CARDS (Exact ISO 85.6 x 54 mm = 242.6 x 153 pt)
  // =========================================================================
  const cardW = 242.6;
  const cardH = 153.1;
  const cardY = 228;
  const cardPositions = [42, 310];

  const walletTitle = safePdfText(config.walletTitle || 'J’AI DES ANIMAUX SEULS CHEZ MOI');
  const walletSub = safePdfText(
    config.walletSubtitle || 'En cas d’accident ou d’hospitalisation, merci de prevenir :',
  );

  for (const cx of cardPositions) {
    page.drawRectangle({
      x: cx,
      y: cardY,
      width: cardW,
      height: cardH,
      color: config.preset === 'atelier' ? softPaper : white,
      borderColor: borderGray,
      borderWidth: 0.9,
      borderDashArray: [4, 3],
    });

    // Header band on wallet card
    const bandH = 34;
    page.drawRectangle({
      x: cx,
      y: cardY + cardH - bandH,
      width: cardW,
      height: bandH,
      color: accent,
    });

    const wTextX = config.picto === 'none' ? cx + 10 : cx + 34;
    if (config.picto !== 'none') {
      drawVectorPicto(page, config.picto, cx + 18, cardY + cardH - bandH / 2, 18, white, accent);
    }

    const wTitleLines = wrapText(walletTitle, bold, 9.2, cardW - (wTextX - cx) - 8);
    let wy = cardY + cardH - (wTitleLines.length > 1 ? 13 : 20);
    for (const line of wTitleLines.slice(0, 2)) {
      page.drawText(line, { x: wTextX, y: wy, size: 9.2, font: bold, color: white });
      wy -= 11;
    }

    // Body of wallet card
    let by = cardY + cardH - bandH - 14;
    for (const line of wrapText(animalSummary.toUpperCase(), bold, 9.5, cardW - 20).slice(0, 2)) {
      page.drawText(line, { x: cx + 10, y: by, size: 9.5, font: bold, color: accent });
      by -= 12;
    }

    for (const line of wrapText(walletSub, regular, 7.8, cardW - 20).slice(0, 2)) {
      page.drawText(line, { x: cx + 10, y: by, size: 7.8, font: regular, color: muted });
      by -= 10;
    }

    by -= 3;
    if (config.contact1Name || config.contact1Phone) {
      const line1 = safePdfText(
        `1. ${config.contact1Name || 'Contact'} : ${config.contact1Phone || '—'}${config.contact1HasKeys ? ' (cles)' : ''}`,
      );
      page.drawText(wrapText(line1, bold, 8.5, cardW - 20)[0] ?? '', {
        x: cx + 10,
        y: by,
        size: 8.5,
        font: bold,
        color: ink,
      });
      by -= 12;
    }

    if (config.contact2Name || config.contact2Phone) {
      const line2 = safePdfText(
        `2. ${config.contact2Name || 'Contact 2'} : ${config.contact2Phone || '—'}${config.contact2HasKeys ? ' (cles)' : ''}`,
      );
      page.drawText(wrapText(line2, regular, 8.2, cardW - 20)[0] ?? '', {
        x: cx + 10,
        y: by,
        size: 8.2,
        font: regular,
        color: ink,
      });
      by -= 12;
    }

    if (config.walletAddress.trim()) {
      const addrLine = safePdfText(`Adresse : ${config.walletAddress}`);
      page.drawText(wrapText(addrLine, regular, 7.5, cardW - 20)[0] ?? '', {
        x: cx + 10,
        y: cardY + 10,
        size: 7.5,
        font: regular,
        color: muted,
      });
    }
  }

  const bytes = await doc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

/**
 * Generates an A4 printable Fiche de Garde PDF for a pet-sitter or friend.
 */
export async function buildSittingSheetPdfBlob(pet: PetProfile): Promise<Blob> {
  const doc = await PDFDocument.create();
  let page = doc.addPage([595.28, 841.89]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const accent = rgb(0.42, 0.33, 0.58); // Suricate plum
  const red = rgb(0.74, 0.14, 0.14);
  const ink = rgb(0.12, 0.14, 0.16);
  const muted = rgb(0.42, 0.45, 0.48);

  let y = 795;
  const margin = 46;
  const maxW = 595.28 - margin * 2;

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      page = doc.addPage([595.28, 841.89]);
      y = 795;
    }
  };

  // Header
  page.drawRectangle({ x: 0, y: 760, width: 595.28, height: 82, color: accent });
  page.drawText(safePdfText(`FICHE DE GARDE · ${pet.name.toUpperCase()}`), {
    x: margin,
    y: 804,
    size: 18,
    font: bold,
    color: rgb(1, 1, 1),
  });
  const sub = safePdfText(
    `${getSpeciesLabel(pet.species)}${pet.breed ? ` (${pet.breed})` : ''} · ${formatPetAge(pet.birthDate)}${pet.icadNumber ? ` · I-CAD : ${pet.icadNumber}` : ''}`,
  );
  page.drawText(sub, { x: margin, y: 780, size: 10.5, font: regular, color: rgb(0.95, 0.93, 0.98) });

  y = 735;

  const drawSectionTitle = (title: string, color = accent) => {
    ensureSpace(36);
    page.drawText(safePdfText(title.toUpperCase()), { x: margin, y, size: 11, font: bold, color });
    y -= 6;
    page.drawLine({
      start: { x: margin, y },
      end: { x: margin + maxW, y },
      color: rgb(0.86, 0.86, 0.88),
      thickness: 0.8,
    });
    y -= 16;
  };

  const drawParagraph = (label: string, text: string) => {
    if (!text.trim()) return;
    const lines = wrapText(`${label ? `${label} : ` : ''}${text}`, regular, 10.5, maxW);
    ensureSpace(lines.length * 14 + 8);
    for (const line of lines) {
      page.drawText(line, { x: margin, y, size: 10.5, font: regular, color: ink });
      y -= 14;
    }
    y -= 4;
  };

  // 1. Important Guidelines Callout
  if (pet.guidelines.length > 0) {
    drawSectionTitle('Consignes & reflexes importants', red);
    for (const g of pet.guidelines) {
      drawParagraph('', `- ${g}`);
    }
    y -= 4;
  }

  // 2. Forbidden Foods Alert
  if (pet.foodMemo.forbidden.length > 0) {
    drawSectionTitle('Aliments interdits / allergies / toxiques', red);
    drawParagraph('', pet.foodMemo.forbidden.join(', '));
    y -= 4;
  }

  // 3. Feeding & Portions
  drawSectionTitle('Alimentation, eau & portions');
  drawParagraph('Nourriture', pet.feeding.brand);
  drawParagraph('Portions', pet.feeding.portions);
  drawParagraph('Horaires', pet.feeding.schedule);
  drawParagraph('Eau', pet.feeding.waterNotes);
  if (pet.foodMemo.loves.length > 0) {
    drawParagraph('Aliments autorises / adores', pet.foodMemo.loves.join(', '));
  }
  if (pet.foodMemo.treats.length > 0) {
    drawParagraph('Friandises', pet.foodMemo.treats.join(', '));
  }
  y -= 4;

  // 4. Routines & Temperament
  drawSectionTitle('Habitudes, caractere & routines');
  drawParagraph('Caractere', pet.temperament);
  drawParagraph('Routine quotidienne', pet.sittingNotes.routine);
  drawParagraph('Litiere / sorties', pet.sittingNotes.litterOrWalks);
  drawParagraph('Cachettes preferees', pet.sittingNotes.hidingSpots);
  drawParagraph('Peurs / choses a eviter', pet.sittingNotes.fears);
  drawParagraph('Autres infos', pet.sittingNotes.extras);
  y -= 4;

  // 5. Contacts
  drawSectionTitle('Contacts & Veterinaire');
  drawParagraph('Proprietaire', pet.ownerPhone || 'Non renseigne');
  drawParagraph(
    'Veterinaire habituel',
    [pet.vetName, pet.vetPhone, pet.vetAddress].filter(Boolean).join(' · ') || 'Non renseigne',
  );
  drawParagraph('Urgences veterinaires', pet.emergencyVetPhone || 'Non renseigne');

  page.drawText(
    safePdfText(`Genere hors ligne avec Skouar · Suricate le ${new Date().toLocaleDateString('fr-FR')}`),
    { x: margin, y: 26, size: 8.5, font: regular, color: muted },
  );

  const bytes = await doc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

/**
 * Generates an A4 Vet Consultation Summary PDF.
 */
export async function buildVetSummaryPdfBlob(pet: PetProfile): Promise<Blob> {
  const doc = await PDFDocument.create();
  let page = doc.addPage([595.28, 841.89]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const accent = rgb(0.09, 0.42, 0.37);
  const ink = rgb(0.12, 0.14, 0.16);
  const muted = rgb(0.42, 0.45, 0.48);

  const margin = 46;
  const maxW = 595.28 - margin * 2;
  let y = 795;

  const ensureSpace = (needed: number) => {
    if (y - needed < 54) {
      page = doc.addPage([595.28, 841.89]);
      y = 795;
    }
  };

  page.drawText(safePdfText(`SYNTHESE VETERINAIRE · ${pet.name.toUpperCase()}`), {
    x: margin,
    y,
    size: 16,
    font: bold,
    color: accent,
  });
  y -= 18;
  page.drawText(
    safePdfText(
      `${getSpeciesLabel(pet.species)}${pet.breed ? ` (${pet.breed})` : ''} · ${formatPetAge(pet.birthDate)} · ${pet.neutered ? 'Sterilise(e)' : 'Non sterilise(e)'}`,
    ),
    { x: margin, y, size: 10.5, font: regular, color: muted },
  );
  y -= 14;
  if (pet.icadNumber) {
    page.drawText(safePdfText(`Identification I-CAD : ${pet.icadNumber}`), {
      x: margin,
      y,
      size: 10,
      font: bold,
      color: ink,
    });
    y -= 16;
  }
  y -= 8;

  const drawBlock = (title: string, rows: string[]) => {
    ensureSpace(34);
    page.drawText(safePdfText(title.toUpperCase()), { x: margin, y, size: 10.5, font: bold, color: accent });
    y -= 14;
    if (rows.length === 0) {
      page.drawText('Aucune entree enregistree.', { x: margin, y, size: 10, font: regular, color: muted });
      y -= 18;
      return;
    }
    for (const r of rows) {
      const lines = wrapText(r, regular, 10, maxW);
      ensureSpace(lines.length * 14 + 6);
      for (const l of lines) {
        page.drawText(l, { x: margin, y, size: 10, font: regular, color: ink });
        y -= 14;
      }
      y -= 3;
    }
    y -= 8;
  };

  const sortedWeights = [...pet.weights].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6);
  drawBlock(
    'Evolution recente du poids',
    sortedWeights.map(
      (w) =>
        `${w.date} : ${formatPetWeight(w.value, pet.weightUnit)}${w.note ? ` (${w.note})` : ''}`,
    ),
  );

  const sortedCare = [...pet.careEvents].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  drawBlock(
    'Derniers soins, vaccins & antiparasitaires',
    sortedCare.map(
      (c) =>
        `${c.date} · [${CARE_EVENT_LABELS[c.type]}] ${c.title}${c.nextDueDate ? ` (rappel : ${c.nextDueDate})` : ''}${c.notes ? ` - ${c.notes}` : ''}`,
    ),
  );

  const sortedObs = [...pet.observations].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  drawBlock(
    'Journal d’observations recentes',
    sortedObs.map(
      (o) =>
        `${o.date} · [${OBSERVATION_CATEGORY_LABELS[o.category]}] ${o.title}${o.details ? ` : ${o.details}` : ''}`,
    ),
  );

  if (pet.guidelines.length > 0 || pet.foodMemo.forbidden.length > 0) {
    drawBlock('Alimentation, allergies & particularites', [
      pet.feeding.brand ? `Alimentation : ${pet.feeding.brand}` : '',
      pet.foodMemo.forbidden.length > 0
        ? `Allergies / Interdits : ${pet.foodMemo.forbidden.join(', ')}`
        : '',
      ...pet.guidelines,
    ].filter(Boolean));
  }

  const bytes = await doc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}

/**
 * Generates an A4 Lost Pet / Emergency Poster PDF with embedded photo.
 */
export async function buildLostPetPosterPdfBlob(pet: PetProfile): Promise<Blob> {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const red = rgb(0.78, 0.12, 0.12);
  const ink = rgb(0.1, 0.12, 0.14);
  const white = rgb(1, 1, 1);

  // Top Alert Banner
  page.drawRectangle({ x: 0, y: 722, width: 595.28, height: 120, color: red });
  const heading = safePdfText(`ANIMAL PERDU · ${pet.name.toUpperCase()}`);
  const hw = bold.widthOfTextAtSize(heading, 28);
  page.drawText(heading, { x: (595.28 - hw) / 2, y: 778, size: 28, font: bold, color: white });
  const sub = safePdfText(
    `${getSpeciesLabel(pet.species)}${pet.breed ? ` · ${pet.breed}` : ''} · ${formatPetAge(pet.birthDate)}`,
  );
  const sw = regular.widthOfTextAtSize(sub, 14);
  page.drawText(sub, { x: (595.28 - sw) / 2, y: 745, size: 14, font: regular, color: white });

  let y = 696;
  const embeddedImg = await tryEmbedDataUrlImage(doc, pet.photoDataUrl);
  if (embeddedImg) {
    const dims = embeddedImg.scaleToFit(380, 290);
    page.drawImage(embeddedImg, {
      x: (595.28 - dims.width) / 2,
      y: y - dims.height,
      width: dims.width,
      height: dims.height,
    });
    y = y - dims.height - 28;
  } else {
    y -= 24;
  }

  const drawCenteredInfo = (label: string, val: string, size = 14) => {
    if (!val.trim()) return;
    const lines = wrapText(`${label ? `${label} : ` : ''}${val}`, regular, size, 480);
    for (const line of lines.slice(0, 3)) {
      const w = regular.widthOfTextAtSize(line, size);
      page.drawText(line, { x: (595.28 - w) / 2, y, size, font: regular, color: ink });
      y -= size + 6;
    }
    y -= 6;
  };

  drawCenteredInfo('Signes distinctifs', pet.distinctiveMarks);
  drawCenteredInfo('Caractere', pet.temperament);
  if (pet.icadNumber) {
    const icad = safePdfText(`N° d’identification I-CAD : ${pet.icadNumber}`);
    const iw = bold.widthOfTextAtSize(icad, 14);
    page.drawText(icad, { x: (595.28 - iw) / 2, y, size: 14, font: bold, color: ink });
    y -= 26;
  }

  // Huge Phone Footer Box
  page.drawRectangle({ x: 46, y: 54, width: 503, height: 96, color: red });
  const callPrompt = 'SI VOUS L’APERCEVEZ, MERCI D’APPELER IMMEDIATEMENT :';
  const cpw = bold.widthOfTextAtSize(callPrompt, 12);
  page.drawText(callPrompt, { x: (595.28 - cpw) / 2, y: 122, size: 12, font: bold, color: white });
  const phoneText = safePdfText(pet.ownerPhone || 'Votre numero de telephone');
  const pw = bold.widthOfTextAtSize(phoneText, 28);
  page.drawText(phoneText, { x: (595.28 - pw) / 2, y: 78, size: 28, font: bold, color: white });

  const bytes = await doc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
