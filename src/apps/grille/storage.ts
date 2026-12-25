import { deleteRecord, getRecordsByApp, putRecord } from '../../core/storage';
import {
  coordToKey,
  evaluateSheet,
  parseLooseNumber,
} from './formulaEngine';
import { SPREADSHEET_TEMPLATES } from './templates';
import type { CellData, Sheet, Workbook } from './types';

const APP_ID = 'grille' as const;

export function makeGrilleId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function createBlankSheet(name = 'Feuille 1'): Sheet {
  return {
    id: makeGrilleId('sheet'),
    name,
    rowCount: 25,
    colCount: 10,
    colWidths: {},
    frozenHeader: true,
    cells: {},
    charts: [],
    conditionalRules: [],
  };
}

export function createBlankWorkbook(name = 'Nouveau classeur'): Workbook {
  const sheet = createBlankSheet('Feuille 1');
  const now = Date.now();
  return {
    id: makeGrilleId('wb'),
    name,
    description: 'Classeur vierge',
    sheets: [sheet],
    activeSheetId: sheet.id,
    createdAt: now,
    updatedAt: now,
  };
}

export async function loadGrilleWorkbooks(): Promise<Workbook[]> {
  const records = await getRecordsByApp(APP_ID);
  const workbooks: Workbook[] = [];
  let initialized = false;

  for (const rec of records) {
    if (rec.collection === 'meta' && rec.id === 'initialized') {
      initialized = true;
    } else if (rec.collection === 'workbooks') {
      workbooks.push(rec.data as Workbook);
    }
  }

  if (!initialized && workbooks.length === 0) {
    const starter = SPREADSHEET_TEMPLATES[0].build();
    await Promise.all([
      putRecord(APP_ID, 'workbooks', starter.id, starter),
      putRecord(APP_ID, 'meta', 'initialized', { done: true, at: Date.now() }),
    ]);
    workbooks.push(starter);
  }

  workbooks.sort((a, b) => b.updatedAt - a.updatedAt);
  return workbooks;
}

export async function saveGrilleWorkbook(wb: Workbook): Promise<void> {
  await putRecord(APP_ID, 'workbooks', wb.id, wb);
}

export async function deleteGrilleWorkbook(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'workbooks', id);
}

// ---------- CSV / TSV Import & Export ----------

export function detectCsvDelimiter(sample: string): ';' | ',' | '\t' {
  const firstLines = sample.split(/\r?\n/).slice(0, 5).join('\n');
  const count = (ch: string) => firstLines.split(ch).length - 1;
  const tabs = count('\t');
  const semis = count(';');
  const commas = count(',');
  if (tabs >= semis && tabs >= commas && tabs > 0) return '\t';
  if (semis >= commas && semis > 0) return ';';
  return ',';
}

export function parseCsvText(raw: string, delimiter?: ';' | ',' | '\t'): string[][] {
  const cleaned = raw.replace(/^\uFEFF/, '');
  const sep = delimiter ?? detectCsvDelimiter(cleaned);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === sep) {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') i += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function csvRowsToSheet(rows: string[][], sheetName: string): Sheet {
  const cells: Record<string, CellData> = {};
  let maxCols = 8;

  rows.forEach((rArr, r) => {
    maxCols = Math.max(maxCols, rArr.length + 1);
    rArr.forEach((val, c) => {
      const trimmed = val.trim();
      if (!trimmed) return;
      const key = coordToKey(r, c);
      if (r === 0) {
        cells[key] = { raw: trimmed, bold: true, bg: 'sand' };
      } else {
        const parsed = parseLooseNumber(trimmed);
        if (parsed && !trimmed.startsWith('=')) {
          cells[key] = {
            raw: String(parsed.value),
            format: parsed.detectedFormat ?? 'auto',
            align: 'right',
          };
        } else {
          cells[key] = { raw: trimmed };
        }
      }
    });
  });

  return {
    id: makeGrilleId('sheet'),
    name: sheetName.slice(0, 28) || 'Import CSV',
    rowCount: Math.max(25, rows.length + 8),
    colCount: Math.min(40, Math.max(8, maxCols)),
    colWidths: {},
    frozenHeader: true,
    cells,
    charts: [],
    conditionalRules: [],
  };
}

export function exportSheetToCsv(sheet: Sheet, delimiter: ';' | ',' = ';'): string {
  const evaluated = evaluateSheet(sheet);
  let lastRow = 0;
  let lastCol = 0;

  for (let r = 0; r < sheet.rowCount; r += 1) {
    for (let c = 0; c < sheet.colCount; c += 1) {
      const cell = sheet.cells[coordToKey(r, c)];
      if (cell && cell.raw.trim() !== '') {
        lastRow = Math.max(lastRow, r);
        lastCol = Math.max(lastCol, c);
      }
    }
  }

  const escapeCsv = (val: string): string => {
    if (val.includes(delimiter) || val.includes('"') || val.includes('\n')) {
      return `"${val.replace(/"/g, '""')}"`;
    }
    return val;
  };

  const lines: string[] = [];
  for (let r = 0; r <= lastRow; r += 1) {
    const cols: string[] = [];
    for (let c = 0; c <= lastCol; c += 1) {
      const key = coordToKey(r, c);
      const ev = evaluated.get(key);
      const cell = sheet.cells[key];
      let out = '';
      if (ev && typeof ev.value === 'number' && delimiter === ';') {
        out = String(ev.value).replace('.', ',');
      } else if (ev && ev.display) {
        out = ev.display;
      } else if (cell?.raw) {
        out = cell.raw;
      }
      cols.push(escapeCsv(out));
    }
    lines.push(cols.join(delimiter));
  }

  // UTF-8 BOM for clean French Excel opening
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

// ---------- Smart CSV / Sheet Cleaner ----------

export interface SheetCleanReport {
  emptyRowsRemoved: number;
  duplicateRowsRemoved: number;
  spacesTrimmed: number;
  numbersConverted: number;
}

export function cleanSheetData(sheet: Sheet): { sheet: Sheet; report: SheetCleanReport } {
  const report: SheetCleanReport = {
    emptyRowsRemoved: 0,
    duplicateRowsRemoved: 0,
    spacesTrimmed: 0,
    numbersConverted: 0,
  };

  // Find last populated row
  let lastUsedRow = -1;
  for (let r = 0; r < sheet.rowCount; r += 1) {
    for (let c = 0; c < sheet.colCount; c += 1) {
      if (sheet.cells[coordToKey(r, c)]?.raw.trim()) {
        lastUsedRow = r;
        break;
      }
    }
  }
  if (lastUsedRow < 0) return { sheet, report };

  const keptRows: (CellData | undefined)[][] = [];
  const seenSignatures = new Set<string>();

  for (let r = 0; r <= lastUsedRow; r += 1) {
    const rowCells: (CellData | undefined)[] = [];
    let hasData = false;

    for (let c = 0; c < sheet.colCount; c += 1) {
      const orig = sheet.cells[coordToKey(r, c)];
      if (!orig || orig.raw === '') {
        rowCells.push(undefined);
        continue;
      }

      let raw = orig.raw;
      const trimmed = raw.replace(/\s+/g, ' ').trim();
      if (trimmed !== raw) {
        raw = trimmed;
        report.spacesTrimmed += 1;
      }

      let nextCell: CellData = { ...orig, raw };

      // Convert French money / percent / comma-decimal text into clean numeric values (skip row 0 header & formulas)
      if (r > 0 && !raw.startsWith('=') && nextCell.format !== 'checkbox' && nextCell.format !== 'date') {
        const parsed = parseLooseNumber(raw);
        if (parsed && (raw.includes('€') || raw.includes('%') || raw.includes(',') || /\s/.test(raw))) {
          nextCell = {
            ...nextCell,
            raw: String(parsed.value),
            format:
              nextCell.format && nextCell.format !== 'auto'
                ? nextCell.format
                : (parsed.detectedFormat ?? 'number'),
            align: nextCell.align ?? 'right',
          };
          report.numbersConverted += 1;
        }
      }

      if (nextCell.raw !== '') hasData = true;
      rowCells.push(nextCell);
    }

    if (!hasData) {
      report.emptyRowsRemoved += 1;
      continue;
    }

    const sig = rowCells.map((c) => (c?.raw ?? '').toLowerCase()).join('\u0001');
    if (r > 0 && seenSignatures.has(sig)) {
      report.duplicateRowsRemoved += 1;
      continue;
    }
    seenSignatures.add(sig);
    keptRows.push(rowCells);
  }

  const nextCells: Record<string, CellData> = {};
  keptRows.forEach((rowArr, r) => {
    rowArr.forEach((cell, c) => {
      if (cell && cell.raw !== '') {
        nextCells[coordToKey(r, c)] = cell;
      }
    });
  });

  return {
    sheet: {
      ...sheet,
      cells: nextCells,
    },
    report,
  };
}

// ---------- Markdown Export for Plume Bridge ----------

export function sheetToMarkdownTable(sheet: Sheet, workbookTitle: string): string {
  const evaluated = evaluateSheet(sheet);
  let lastRow = 0;
  let lastCol = 0;

  for (let r = 0; r < sheet.rowCount; r += 1) {
    for (let c = 0; c < sheet.colCount; c += 1) {
      const cell = sheet.cells[coordToKey(r, c)];
      if (cell && cell.raw.trim() !== '') {
        lastRow = Math.max(lastRow, r);
        lastCol = Math.max(lastCol, c);
      }
    }
  }

  const esc = (s: string) => s.replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const lines: string[] = [`# ${workbookTitle} — ${sheet.name}`, ''];

  for (let r = 0; r <= lastRow; r += 1) {
    const vals: string[] = [];
    for (let c = 0; c <= lastCol; c += 1) {
      const key = coordToKey(r, c);
      const ev = evaluated.get(key);
      vals.push(esc(ev?.display ?? ''));
    }
    lines.push(`| ${vals.join(' | ')} |`);
    if (r === 0) {
      lines.push(`| ${vals.map(() => '---').join(' | ')} |`);
    }
  }

  return `${lines.join('\n')}\n`;
}
