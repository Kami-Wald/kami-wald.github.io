import JSZip from 'jszip';

// ---------------------------------------------------------------------------
// 100% Offline .DOCX (Word) Parser using JSZip + DOMParser
// ---------------------------------------------------------------------------

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getElementsByLocalName(parent: Document | Element, localName: string): Element[] {
  const result: Element[] = [];
  const all = parent.getElementsByTagName('*');
  for (let i = 0; i < all.length; i += 1) {
    const el = all[i];
    if (el.localName === localName) {
      result.push(el);
    }
  }
  return result;
}

function getDirectChildrenByLocalName(parent: Element, localName: string): Element[] {
  const out: Element[] = [];
  for (let i = 0; i < parent.children.length; i += 1) {
    const child = parent.children[i];
    if (child.localName === localName) out.push(child);
  }
  return out;
}

export interface ParsedDocx {
  markdown: string;
  html: string;
  plainText: string;
  paragraphCount: number;
}

export async function parseDocxFile(file: File): Promise<ParsedDocx> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const docEntry = zip.file('word/document.xml');
  if (!docEntry) {
    throw new Error('Ce fichier .docx ne contient pas de contenu word/document.xml valide.');
  }

  const xmlText = await docEntry.async('text');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const body = getElementsByLocalName(xmlDoc, 'body')[0];
  if (!body) {
    throw new Error('Structure du document Word introuvable.');
  }

  const mdBlocks: string[] = [];
  const htmlBlocks: string[] = [];
  const txtBlocks: string[] = [];
  let paragraphCount = 0;

  const extractParagraph = (pEl: Element) => {
    const pPr = getDirectChildrenByLocalName(pEl, 'pPr')[0];
    const pStyle = pPr ? getDirectChildrenByLocalName(pPr, 'pStyle')[0] : undefined;
    const styleVal = (pStyle?.getAttribute('w:val') ?? pStyle?.getAttribute('val') ?? '').toLowerCase();
    const isList = Boolean(pPr && getDirectChildrenByLocalName(pPr, 'numPr').length > 0);

    let headingLevel = 0;
    if (styleVal.includes('heading1') || styleVal.includes('titre1') || styleVal === 'title' || styleVal === 'titre') {
      headingLevel = 1;
    } else if (styleVal.includes('heading2') || styleVal.includes('titre2') || styleVal === 'subtitle') {
      headingLevel = 2;
    } else if (styleVal.includes('heading3') || styleVal.includes('titre3')) {
      headingLevel = 3;
    }

    const runs = getElementsByLocalName(pEl, 'r');
    let mdLine = '';
    let htmlLine = '';
    let txtLine = '';

    for (const r of runs) {
      const rPr = getDirectChildrenByLocalName(r, 'rPr')[0];
      const isBold = Boolean(rPr && getDirectChildrenByLocalName(rPr, 'b').length > 0);
      const isItalic = Boolean(rPr && getDirectChildrenByLocalName(rPr, 'i').length > 0);

      let runText = '';
      for (let c = 0; c < r.children.length; c += 1) {
        const child = r.children[c];
        if (child.localName === 't') runText += child.textContent ?? '';
        else if (child.localName === 'tab') runText += '  ';
        else if (child.localName === 'br') runText += '\n';
      }
      if (!runText) continue;

      txtLine += runText;

      let mdPart = runText;
      let htmlPart = escapeHtml(runText).replace(/\n/g, '<br />');
      if (isBold && isItalic) {
        mdPart = `***${mdPart.trim()}***`;
        htmlPart = `<strong><em>${htmlPart}</em></strong>`;
      } else if (isBold) {
        mdPart = `**${mdPart.trim()}**`;
        htmlPart = `<strong>${htmlPart}</strong>`;
      } else if (isItalic) {
        mdPart = `*${mdPart.trim()}*`;
        htmlPart = `<em>${htmlPart}</em>`;
      }
      mdLine += mdPart;
      htmlLine += htmlPart;
    }

    const cleanTxt = txtLine.trim();
    if (!cleanTxt) return;
    paragraphCount += 1;

    if (headingLevel === 1) {
      mdBlocks.push(`# ${cleanTxt}`);
      htmlBlocks.push(`<h1>${htmlLine}</h1>`);
      txtBlocks.push(cleanTxt.toUpperCase());
    } else if (headingLevel === 2) {
      mdBlocks.push(`## ${cleanTxt}`);
      htmlBlocks.push(`<h2>${htmlLine}</h2>`);
      txtBlocks.push(cleanTxt);
    } else if (headingLevel === 3) {
      mdBlocks.push(`### ${cleanTxt}`);
      htmlBlocks.push(`<h3>${htmlLine}</h3>`);
      txtBlocks.push(cleanTxt);
    } else if (isList) {
      mdBlocks.push(`- ${mdLine.trim()}`);
      htmlBlocks.push(`<ul><li>${htmlLine}</li></ul>`);
      txtBlocks.push(`• ${cleanTxt}`);
    } else {
      mdBlocks.push(mdLine.trim());
      htmlBlocks.push(`<p>${htmlLine}</p>`);
      txtBlocks.push(cleanTxt);
    }
  };

  for (let i = 0; i < body.children.length; i += 1) {
    const child = body.children[i];
    if (child.localName === 'p') {
      extractParagraph(child);
    } else if (child.localName === 'tbl') {
      const trs = getDirectChildrenByLocalName(child, 'tr');
      const tableRows: string[][] = [];
      for (const tr of trs) {
        const tcs = getDirectChildrenByLocalName(tr, 'tc');
        const cells = tcs.map((tc) =>
          getElementsByLocalName(tc, 't')
            .map((t) => t.textContent ?? '')
            .join('')
            .replace(/\s+/g, ' ')
            .trim(),
        );
        if (cells.length > 0) tableRows.push(cells);
      }
      if (tableRows.length > 0) {
        const colCount = Math.max(...tableRows.map((r) => r.length));
        const norm = tableRows.map((r) => Array.from({ length: colCount }, (_, idx) => r[idx] ?? ''));
        const mdTable = [
          `| ${norm[0].map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`,
          `| ${norm[0].map(() => '---').join(' | ')} |`,
          ...norm.slice(1).map((r) => `| ${r.map((c) => c.replace(/\|/g, '\\|')).join(' | ')} |`),
        ].join('\n');
        mdBlocks.push(mdTable);
        htmlBlocks.push(
          `<table><thead><tr>${norm[0]
            .map((c) => `<th>${escapeHtml(c)}</th>`)
            .join('')}</tr></thead><tbody>${norm
            .slice(1)
            .map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c)}</td>`).join('')}</tr>`)
            .join('')}</tbody></table>`,
        );
        txtBlocks.push(norm.map((r) => r.join('\t')).join('\n'));
      }
    }
  }

  const title = file.name.replace(/\.docx$/i, '');
  const mergedHtmlBody = htmlBlocks.join('\n').replace(/<\/ul>\n<ul>/g, '\n');
  const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 72ch; margin: 3rem auto; padding: 0 1.25rem; line-height: 1.65; color: #1a1f1e; background: #fafaf8; }
    h1, h2, h3 { line-height: 1.25; margin-top: 1.5em; }
    table { border-collapse: collapse; width: 100%; margin: 1.5rem 0; }
    th, td { border: 1px solid #d5dad4; padding: .5rem .7rem; text-align: left; font-size: .9rem; }
    th { background: #f2f4f0; }
  </style>
</head>
<body>
${mergedHtmlBody}
</body>
</html>`;

  return {
    markdown: `${mdBlocks.join('\n\n')}\n`,
    html,
    plainText: `${txtBlocks.join('\n\n')}\n`,
    paragraphCount,
  };
}

// ---------------------------------------------------------------------------
// 100% Offline .XLSX (Excel) Parser using JSZip + DOMParser
// ---------------------------------------------------------------------------

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

export interface ParsedXlsx {
  sheetName: string;
  headers: string[];
  rows: string[][];
}

export async function parseXlsxFile(file: File): Promise<ParsedXlsx> {
  const zip = await JSZip.loadAsync(await file.arrayBuffer());
  const parser = new DOMParser();

  // 1) Read Shared Strings table if present
  const sharedStrings: string[] = [];
  const ssFile = zip.file('xl/sharedStrings.xml');
  if (ssFile) {
    const ssXml = parser.parseFromString(await ssFile.async('text'), 'application/xml');
    const siNodes = getElementsByLocalName(ssXml, 'si');
    for (const si of siNodes) {
      const text = getElementsByLocalName(si, 't')
        .map((t) => t.textContent ?? '')
        .join('');
      sharedStrings.push(text);
    }
  }

  // 2) Detect first worksheet name
  let sheetName = 'Feuille 1';
  const wbFile = zip.file('xl/workbook.xml');
  if (wbFile) {
    const wbXml = parser.parseFromString(await wbFile.async('text'), 'application/xml');
    const sheetEl = getElementsByLocalName(wbXml, 'sheet')[0];
    if (sheetEl?.getAttribute('name')) {
      sheetName = sheetEl.getAttribute('name')!;
    }
  }

  // 3) Find first worksheet XML
  let sheetEntry = zip.file('xl/worksheets/sheet1.xml');
  if (!sheetEntry) {
    const candidate = Object.keys(zip.files)
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort()[0];
    if (candidate) sheetEntry = zip.file(candidate);
  }
  if (!sheetEntry) {
    throw new Error('Aucune feuille de calcul trouvée dans ce fichier .xlsx.');
  }

  const sheetXml = parser.parseFromString(await sheetEntry.async('text'), 'application/xml');
  const rowNodes = getElementsByLocalName(sheetXml, 'row');

  const rawMatrix: string[][] = [];
  let maxCols = 0;

  for (const rowEl of rowNodes) {
    const cellNodes = getDirectChildrenByLocalName(rowEl, 'c');
    const rowArr: string[] = [];

    for (const cell of cellNodes) {
      const ref = cell.getAttribute('r') ?? '';
      const colMatch = /^([A-Z]+)/i.exec(ref);
      const colIdx = colMatch ? colLettersToIndex(colMatch[1].toUpperCase()) : rowArr.length;
      const cellType = cell.getAttribute('t') ?? '';

      let val = '';
      if (cellType === 's') {
        const vNode = getDirectChildrenByLocalName(cell, 'v')[0];
        const ssIdx = Number(vNode?.textContent ?? -1);
        val = ssIdx >= 0 && ssIdx < sharedStrings.length ? sharedStrings[ssIdx] : '';
      } else if (cellType === 'inlineStr') {
        val = getElementsByLocalName(cell, 't')
          .map((t) => t.textContent ?? '')
          .join('');
      } else if (cellType === 'b') {
        const vNode = getDirectChildrenByLocalName(cell, 'v')[0];
        val = vNode?.textContent === '1' ? 'VRAI' : 'FAUX';
      } else {
        const vNode = getDirectChildrenByLocalName(cell, 'v')[0];
        val = vNode?.textContent ?? '';
      }

      rowArr[colIdx] = val.trim();
      if (colIdx + 1 > maxCols) maxCols = colIdx + 1;
    }

    if (rowArr.some((c) => c && c.length > 0)) {
      rawMatrix.push(rowArr);
    }
  }

  if (rawMatrix.length === 0) {
    return { sheetName, headers: [], rows: [] };
  }

  const normalizeRow = (r: string[]) =>
    Array.from({ length: maxCols }, (_, i) => r[i] ?? '');

  const headers = normalizeRow(rawMatrix[0]).map((h, i) => h || `Colonne_${i + 1}`);
  const rows = rawMatrix.slice(1).map(normalizeRow);
  return { sheetName, headers, rows };
}
