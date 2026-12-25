import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownZA,
  ArrowUpAZ,
  BarChartHorizontal,
  Bold,
  Check,
  CheckSquare,
  Eraser,
  Filter,
  Italic,
  Lock,
  Palette,
  Plus,
  Sigma,
  SlidersHorizontal,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import {
  colIndexToLetter,
  coordToKey,
  evaluateSheet,
  formatCellValue,
  isTruthyBooleanRaw,
  parseLooseNumber,
} from './formulaEngine';
import { cleanSheetData, makeGrilleId } from './storage';
import {
  CELL_BG_META,
  CELL_BG_ORDER,
  type CellBg,
  type CellCoord,
  type CellData,
  type CellFormat,
  type CellRange,
  type ConditionalRule,
  type Sheet,
} from './types';

interface SpreadsheetGridProps {
  sheet: Sheet;
  onChangeSheet: (updater: (prev: Sheet) => Sheet) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const DEFAULT_COL_WIDTH = 122;

function normalizeRange(range: CellRange): {
  rMin: number;
  rMax: number;
  cMin: number;
  cMax: number;
} {
  return {
    rMin: Math.min(range.start.row, range.end.row),
    rMax: Math.max(range.start.row, range.end.row),
    cMin: Math.min(range.start.col, range.end.col),
    cMax: Math.max(range.start.col, range.end.col),
  };
}

export function SpreadsheetGrid({ sheet, onChangeSheet, onNotify }: SpreadsheetGridProps) {
  const [selection, setSelection] = useState<CellRange>({
    start: { row: 0, col: 0 },
    end: { row: 0, col: 0 },
  });
  const [editingCoord, setEditingCoord] = useState<CellCoord | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [isDragging, setIsDragging] = useState(false);

  const [bgMenuOpen, setBgMenuOpen] = useState(false);
  const [condMenuOpen, setCondMenuOpen] = useState(false);
  const [condRuleType, setCondRuleType] = useState<'sign' | 'gt' | 'lt'>('sign');
  const [condThreshold, setCondThreshold] = useState('0');
  const [filterText, setFilterText] = useState('');
  const [showFilterBar, setShowFilterBar] = useState(false);

  const gridContainerRef = useRef<HTMLDivElement | null>(null);
  const cellInputRef = useRef<HTMLInputElement | null>(null);
  const resizingRef = useRef<{ col: number; startX: number; startWidth: number } | null>(null);

  // Reset selection safely when switching sheets
  useEffect(() => {
    setSelection({ start: { row: 0, col: 0 }, end: { row: 0, col: 0 } });
    setEditingCoord(null);
    setFilterText('');
    setBgMenuOpen(false);
    setCondMenuOpen(false);
  }, [sheet.id]);

  // Stop drag selection on global mouseup
  useEffect(() => {
    const handleUp = () => {
      setIsDragging(false);
      resizingRef.current = null;
    };
    const handleMove = (ev: MouseEvent) => {
      const r = resizingRef.current;
      if (!r) return;
      const nextWidth = Math.max(68, Math.min(360, Math.round(r.startWidth + (ev.clientX - r.startX))));
      onChangeSheet((prev) => ({
        ...prev,
        colWidths: { ...prev.colWidths, [r.col]: nextWidth },
      }));
    };
    window.addEventListener('mouseup', handleUp);
    window.addEventListener('mousemove', handleMove);
    return () => {
      window.removeEventListener('mouseup', handleUp);
      window.removeEventListener('mousemove', handleMove);
    };
  }, [onChangeSheet]);

  const evaluated = useMemo(() => evaluateSheet(sheet), [sheet]);

  const activeCoord = selection.start;
  const activeKey = coordToKey(activeCoord.row, activeCoord.col);
  const activeCell: CellData = sheet.cells[activeKey] ?? { raw: '' };
  const activeEval = evaluated.get(activeKey);

  // Column max positive value for proportional inline data bars
  const colMaxValues = useMemo(() => {
    const maxByCol = new Map<number, number>();
    for (let c = 0; c < sheet.colCount; c += 1) {
      let maxAbs = 0;
      for (let r = 0; r < sheet.rowCount; r += 1) {
        const key = coordToKey(r, c);
        const cell = sheet.cells[key];
        if (!cell?.dataBar) continue;
        const val = evaluated.get(key)?.numericValue;
        if (val !== null && val !== undefined) {
          maxAbs = Math.max(maxAbs, Math.abs(val));
        }
      }
      if (maxAbs > 0) maxByCol.set(c, maxAbs);
    }
    return maxByCol;
  }, [sheet, evaluated]);

  // Visible rows respecting optional quick filter (never hides header row 0 when frozenHeader is true)
  const visibleRowIndices = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const indices: number[] = [];
    for (let r = 0; r < sheet.rowCount; r += 1) {
      if (!q || (sheet.frozenHeader && r === 0)) {
        indices.push(r);
        continue;
      }
      let matched = false;
      for (let c = 0; c < sheet.colCount; c += 1) {
        const key = coordToKey(r, c);
        const disp = evaluated.get(key)?.display ?? '';
        const raw = sheet.cells[key]?.raw ?? '';
        if (disp.toLowerCase().includes(q) || raw.toLowerCase().includes(q)) {
          matched = true;
          break;
        }
      }
      if (matched) indices.push(r);
    }
    return indices;
  }, [sheet, evaluated, filterText]);

  // Instant selection summary stats
  const selectionSummary = useMemo(() => {
    const { rMin, rMax, cMin, cMax } = normalizeRange(selection);
    const nums: number[] = [];
    let nonEmpty = 0;
    let firstFormat: CellFormat = 'auto';

    for (let r = rMin; r <= rMax; r += 1) {
      for (let c = cMin; c <= cMax; c += 1) {
        const key = coordToKey(r, c);
        const cell = sheet.cells[key];
        const ev = evaluated.get(key);
        if (cell && cell.raw.trim() !== '') nonEmpty += 1;
        if (ev && ev.numericValue !== null) {
          nums.push(ev.numericValue);
          if (firstFormat === 'auto' && cell?.format && cell.format !== 'auto') {
            firstFormat = cell.format;
          }
        }
      }
    }

    const totalCells = (rMax - rMin + 1) * (cMax - cMin + 1);
    const rangeLabel =
      rMin === rMax && cMin === cMax
        ? coordToKey(rMin, cMin)
        : `${coordToKey(rMin, cMin)}:${coordToKey(rMax, cMax)}`;

    if (nums.length === 0) {
      return { rangeLabel, totalCells, nonEmpty, count: 0, sum: 0, avg: 0, min: 0, max: 0, fmt: firstFormat };
    }
    const sum = nums.reduce((a, b) => a + b, 0);
    return {
      rangeLabel,
      totalCells,
      nonEmpty,
      count: nums.length,
      sum,
      avg: sum / nums.length,
      min: Math.min(...nums),
      max: Math.max(...nums),
      fmt: firstFormat,
    };
  }, [selection, sheet, evaluated]);

  const commitEdit = useCallback(
    (coord: CellCoord, rawValue: string) => {
      const key = coordToKey(coord.row, coord.col);
      onChangeSheet((prev) => {
        const existing = prev.cells[key] ?? { raw: '' };
        const trimmed = rawValue.trim();
        let nextFormat = existing.format;
        let nextAlign = existing.align;

        if (!nextFormat || nextFormat === 'auto') {
          const parsed = parseLooseNumber(trimmed);
          if (parsed?.detectedFormat) {
            nextFormat = parsed.detectedFormat;
          }
          if (parsed && !nextAlign) {
            nextAlign = 'right';
          }
        }

        if (trimmed === '' && !existing.bold && !existing.italic && (!existing.bg || existing.bg === 'none') && existing.format !== 'checkbox') {
          const nextCells = { ...prev.cells };
          delete nextCells[key];
          return { ...prev, cells: nextCells };
        }

        return {
          ...prev,
          cells: {
            ...prev.cells,
            [key]: {
              ...existing,
              raw: rawValue,
              format: nextFormat,
              align: nextAlign,
            },
          },
        };
      });
    },
    [onChangeSheet],
  );

  const startEditing = useCallback(
    (coord: CellCoord, initialChar?: string) => {
      const key = coordToKey(coord.row, coord.col);
      const cell = sheet.cells[key];
      if (cell?.format === 'checkbox') return;
      setEditingCoord(coord);
      setEditDraft(initialChar !== undefined ? initialChar : (cell?.raw ?? ''));
      window.requestAnimationFrame(() => {
        cellInputRef.current?.focus();
      });
    },
    [sheet.cells],
  );

  const finishEditing = useCallback(
    (moveDelta?: { dRow: number; dCol: number }) => {
      if (editingCoord) {
        commitEdit(editingCoord, editDraft);
        setEditingCoord(null);
      }
      if (moveDelta) {
        setSelection((prev) => {
          const nextRow = Math.max(0, Math.min(sheet.rowCount - 1, prev.start.row + moveDelta.dRow));
          const nextCol = Math.max(0, Math.min(sheet.colCount - 1, prev.start.col + moveDelta.dCol));
          return { start: { row: nextRow, col: nextCol }, end: { row: nextRow, col: nextCol } };
        });
        window.requestAnimationFrame(() => gridContainerRef.current?.focus());
      }
    },
    [editingCoord, editDraft, commitEdit, sheet.rowCount, sheet.colCount],
  );

  const applyToSelectedRange = useCallback(
    (updater: (cell: CellData, key: string) => CellData) => {
      const { rMin, rMax, cMin, cMax } = normalizeRange(selection);
      onChangeSheet((prev) => {
        const nextCells = { ...prev.cells };
        for (let r = rMin; r <= rMax; r += 1) {
          for (let c = cMin; c <= cMax; c += 1) {
            const key = coordToKey(r, c);
            const curr = nextCells[key] ?? { raw: '' };
            nextCells[key] = updater(curr, key);
          }
        }
        return { ...prev, cells: nextCells };
      });
    },
    [selection, onChangeSheet],
  );

  const clearSelectedRange = useCallback(() => {
    const { rMin, rMax, cMin, cMax } = normalizeRange(selection);
    onChangeSheet((prev) => {
      const nextCells = { ...prev.cells };
      for (let r = rMin; r <= rMax; r += 1) {
        for (let c = cMin; c <= cMax; c += 1) {
          const key = coordToKey(r, c);
          const curr = nextCells[key];
          if (!curr) continue;
          if (curr.format === 'checkbox') {
            nextCells[key] = { ...curr, raw: 'FALSE' };
          } else {
            nextCells[key] = { ...curr, raw: '' };
          }
        }
      }
      return { ...prev, cells: nextCells };
    });
  }, [selection, onChangeSheet]);

  const handleCopySelection = useCallback(async () => {
    const { rMin, rMax, cMin, cMax } = normalizeRange(selection);
    const lines: string[] = [];
    for (let r = rMin; r <= rMax; r += 1) {
      const cols: string[] = [];
      for (let c = cMin; c <= cMax; c += 1) {
        const key = coordToKey(r, c);
        cols.push(evaluated.get(key)?.display ?? sheet.cells[key]?.raw ?? '');
      }
      lines.push(cols.join('\t'));
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onNotify('Plage copiée dans le presse-papiers.', 'info');
    } catch {
      // Clipboard blocked
    }
  }, [selection, evaluated, sheet.cells, onNotify]);

  const handlePasteText = useCallback(
    (text: string) => {
      const rows = text.replace(/\r\n/g, '\n').split('\n');
      if (rows.length > 1 && rows[rows.length - 1] === '') rows.pop();
      const base = selection.start;

      onChangeSheet((prev) => {
        const nextCells = { ...prev.cells };
        let nextRowCount = prev.rowCount;
        let nextColCount = prev.colCount;

        rows.forEach((line, dr) => {
          const cols = line.split('\t');
          cols.forEach((val, dc) => {
            const tr = base.row + dr;
            const tc = base.col + dc;
            if (tr >= nextRowCount) nextRowCount = tr + 4;
            if (tc >= nextColCount) nextColCount = Math.min(40, tc + 2);
            const key = coordToKey(tr, tc);
            const existing = nextCells[key] ?? { raw: '' };
            const parsed = parseLooseNumber(val);
            nextCells[key] = {
              ...existing,
              raw: parsed && !val.trim().startsWith('=') ? String(parsed.value) : val.trim(),
              format: existing.format ?? parsed?.detectedFormat,
              align: existing.align ?? (parsed ? 'right' : undefined),
            };
          });
        });

        return {
          ...prev,
          rowCount: nextRowCount,
          colCount: nextColCount,
          cells: nextCells,
        };
      });
    },
    [selection.start, onChangeSheet],
  );

  const handleGridKeyDown = (ev: KeyboardEvent<HTMLDivElement>) => {
    if (editingCoord) return;

    if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'c') {
      ev.preventDefault();
      void handleCopySelection();
      return;
    }

    if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown' || ev.key === 'ArrowLeft' || ev.key === 'ArrowRight') {
      ev.preventDefault();
      const dRow = ev.key === 'ArrowUp' ? -1 : ev.key === 'ArrowDown' ? 1 : 0;
      const dCol = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : 0;
      setSelection((prev) => {
        if (ev.shiftKey) {
          return {
            start: prev.start,
            end: {
              row: Math.max(0, Math.min(sheet.rowCount - 1, prev.end.row + dRow)),
              col: Math.max(0, Math.min(sheet.colCount - 1, prev.end.col + dCol)),
            },
          };
        }
        const nr = Math.max(0, Math.min(sheet.rowCount - 1, prev.start.row + dRow));
        const nc = Math.max(0, Math.min(sheet.colCount - 1, prev.start.col + dCol));
        return { start: { row: nr, col: nc }, end: { row: nr, col: nc } };
      });
      return;
    }

    if (ev.key === 'Tab') {
      ev.preventDefault();
      const delta = ev.shiftKey ? -1 : 1;
      setSelection((prev) => {
        const nc = Math.max(0, Math.min(sheet.colCount - 1, prev.start.col + delta));
        return { start: { row: prev.start.row, col: nc }, end: { row: prev.start.row, col: nc } };
      });
      return;
    }

    if (ev.key === 'Enter' || ev.key === 'F2') {
      ev.preventDefault();
      if (activeCell.format === 'checkbox') {
        const nextVal = isTruthyBooleanRaw(activeCell.raw) ? 'FALSE' : 'TRUE';
        commitEdit(activeCoord, nextVal);
      } else {
        startEditing(activeCoord);
      }
      return;
    }

    if (ev.key === ' ' && activeCell.format === 'checkbox') {
      ev.preventDefault();
      const nextVal = isTruthyBooleanRaw(activeCell.raw) ? 'FALSE' : 'TRUE';
      commitEdit(activeCoord, nextVal);
      return;
    }

    if (ev.key === 'Backspace' || ev.key === 'Delete') {
      ev.preventDefault();
      clearSelectedRange();
      return;
    }

    // Start typing directly into cell
    if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
      ev.preventDefault();
      startEditing(activeCoord, ev.key);
    }
  };

  const handleSortActiveColumn = (direction: 'asc' | 'desc') => {
    const col = activeCoord.col;
    const startRow = sheet.frozenHeader ? 1 : 0;

    // Gather contiguous populated rows starting at startRow (stop before TOTAL row if detected at bottom)
    const rowData: { origRow: number; cells: (CellData | undefined)[]; sortVal: string | number }[] = [];
    for (let r = startRow; r < sheet.rowCount; r += 1) {
      const cellsArr: (CellData | undefined)[] = [];
      let hasAny = false;
      for (let c = 0; c < sheet.colCount; c += 1) {
        const cell = sheet.cells[coordToKey(r, c)];
        if (cell && cell.raw.trim() !== '') hasAny = true;
        cellsArr.push(cell);
      }
      if (!hasAny) continue;
      // Leave summary rows starting with "TOTAL" or "BILAN" pinned at bottom
      const firstLabel = (cellsArr[0]?.raw ?? '').trim().toUpperCase();
      if (firstLabel.startsWith('TOTAL') || firstLabel.startsWith('BILAN') || firstLabel.startsWith('MOYENNE') || firstLabel.startsWith('DÉJÀ')) {
        continue;
      }
      const evCell = evaluated.get(coordToKey(r, col));
      const sortVal =
        evCell?.numericValue !== null && evCell?.numericValue !== undefined
          ? evCell.numericValue
          : (evCell?.display ?? '').toLowerCase();
      rowData.push({ origRow: r, cells: cellsArr, sortVal });
    }

    if (rowData.length < 2) {
      onNotify('Pas assez de lignes à trier dans cette colonne.', 'info');
      return;
    }

    const sorted = [...rowData].sort((a, b) => {
      if (typeof a.sortVal === 'number' && typeof b.sortVal === 'number') {
        return direction === 'asc' ? a.sortVal - b.sortVal : b.sortVal - a.sortVal;
      }
      const cmp = String(a.sortVal).localeCompare(String(b.sortVal), 'fr', { numeric: true });
      return direction === 'asc' ? cmp : -cmp;
    });

    const targetRowSlots = rowData.map((r) => r.origRow);

    onChangeSheet((prev) => {
      const nextCells = { ...prev.cells };
      targetRowSlots.forEach((slotRow, idx) => {
        const chosen = sorted[idx];
        for (let c = 0; c < prev.colCount; c += 1) {
          const key = coordToKey(slotRow, c);
          const cell = chosen.cells[c];
          if (cell) nextCells[key] = cell;
          else delete nextCells[key];
        }
      });
      return { ...prev, cells: nextCells };
    });
    onNotify(
      `Colonne ${colIndexToLetter(col)} triée (${direction === 'asc' ? 'croissant' : 'décroissant'}).`,
      'success',
    );
  };

  const handleRunSmartCleaner = () => {
    const { sheet: cleaned, report } = cleanSheetData(sheet);
    const totalChanges =
      report.emptyRowsRemoved +
      report.duplicateRowsRemoved +
      report.spacesTrimmed +
      report.numbersConverted;
    if (totalChanges === 0) {
      onNotify('Feuille déjà propre : aucun doublon, ligne vide ou montant texte détecté.', 'info');
      return;
    }
    onChangeSheet(() => cleaned);
    const details: string[] = [];
    if (report.numbersConverted > 0) details.push(`${report.numbersConverted} nombre(s) converti(s)`);
    if (report.duplicateRowsRemoved > 0) details.push(`${report.duplicateRowsRemoved} doublon(s) supprimé(s)`);
    if (report.emptyRowsRemoved > 0) details.push(`${report.emptyRowsRemoved} ligne(s) vide(s) retirée(s)`);
    if (report.spacesTrimmed > 0) details.push(`${report.spacesTrimmed} espace(s) nettoyé(s)`);
    onNotify(`Nettoyage effectué : ${details.join(', ')}.`, 'success');
  };

  const handleInsertQuickFormula = (fnName: string) => {
    const { rMin, rMax, cMin, cMax } = normalizeRange(selection);
    const hasRange = rMin !== rMax || cMin !== cMax;

    if (hasRange) {
      // Put formula right below the selection range!
      const targetRow = Math.min(sheet.rowCount - 1, rMax + 1);
      const targetCol = cMin;
      const ref = `${coordToKey(rMin, cMin)}:${coordToKey(rMax, cMax)}`;
      const formula =
        fnName === 'SI'
          ? `=SI(${coordToKey(rMin, cMin)}>0;"Oui";"Non")`
          : fnName === 'NB.SI'
            ? `=NB.SI(${ref};"VRAI")`
            : `=${fnName}(${ref})`;
      commitEdit({ row: targetRow, col: targetCol }, formula);
      setSelection({
        start: { row: targetRow, col: targetCol },
        end: { row: targetRow, col: targetCol },
      });
      onNotify(`Formule ${formula} insérée en ${coordToKey(targetRow, targetCol)}.`, 'success');
    } else {
      const aboveEnd = Math.max(0, activeCoord.row - 1);
      const aboveStart = sheet.frozenHeader ? 1 : 0;
      const colLet = colIndexToLetter(activeCoord.col);
      const suggestedRange =
        aboveEnd >= aboveStart ? `${colLet}${aboveStart + 1}:${colLet}${aboveEnd + 1}` : 'A2:A10';
      const draft =
        fnName === 'SI'
          ? `=SI(${colLet}2>0;"Oui";"Non")`
          : fnName === 'NB.SI'
            ? `=NB.SI(${suggestedRange};"VRAI")`
            : `=${fnName}(${suggestedRange})`;
      startEditing(activeCoord, draft);
    }
  };

  const handleAddConditionalRule = () => {
    const parsedThreshold = Number(condThreshold.replace(',', '.'));
    const rule: ConditionalRule = {
      id: makeGrilleId('rule'),
      colIndex: activeCoord.col,
      type: condRuleType,
      threshold: condRuleType === 'sign' ? undefined : Number.isFinite(parsedThreshold) ? parsedThreshold : 0,
    };
    onChangeSheet((prev) => ({
      ...prev,
      conditionalRules: [...prev.conditionalRules, rule],
    }));
    setCondMenuOpen(false);
    onNotify(`Règle conditionnelle ajoutée sur la colonne ${colIndexToLetter(activeCoord.col)}.`, 'success');
  };

  const getConditionalClass = (row: number, col: number, numericVal: number | null): string => {
    if (numericVal === null || (sheet.frozenHeader && row === 0)) return '';
    const rules = sheet.conditionalRules.filter((r) => r.colIndex === col);
    for (const rule of rules) {
      if (rule.type === 'sign') {
        if (numericVal > 0) return 'text-emerald-700 dark:text-emerald-400 font-medium';
        if (numericVal < 0) return 'text-red-600 dark:text-red-400 font-medium';
      } else if (rule.type === 'gt' && rule.threshold !== undefined && numericVal > rule.threshold) {
        return 'text-emerald-700 dark:text-emerald-400 bg-emerald-500/10 font-medium';
      } else if (rule.type === 'lt' && rule.threshold !== undefined && numericVal < rule.threshold) {
        return 'text-red-600 dark:text-red-400 bg-red-500/10 font-medium';
      }
    }
    return '';
  };

  const normSel = normalizeRange(selection);
  const colRulesForActive = sheet.conditionalRules.filter((r) => r.colIndex === activeCoord.col);

  return (
    <div className="flex flex-col border border-[var(--sk-border)] rounded-xl bg-[var(--sk-surface)] overflow-hidden">
      {/* Row 1: Compact Formatting & Tools Toolbar */}
      <div className="px-3 py-2 border-b border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-wrap items-center gap-1.5">
        {/* Format selector */}
        <select
          aria-label="Format de cellule"
          value={activeCell.format ?? 'auto'}
          onChange={(e) => {
            const fmt = e.target.value as CellFormat;
            applyToSelectedRange((cell) => ({
              ...cell,
              format: fmt,
              raw: fmt === 'checkbox' && !cell.raw ? 'FALSE' : cell.raw,
              align:
                fmt === 'checkbox'
                  ? 'center'
                  : fmt === 'currency' || fmt === 'number' || fmt === 'percent'
                    ? 'right'
                    : cell.align,
            }));
          }}
          className="h-8 px-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs font-medium text-[var(--sk-ink)] focus:outline-none focus:border-[#7D3C5C] cursor-pointer"
        >
          <option value="auto">Format auto</option>
          <option value="currency">Euros (€)</option>
          <option value="percent">Pourcentage (%)</option>
          <option value="number">Nombre</option>
          <option value="date">Date</option>
          <option value="checkbox">Case à cocher</option>
          <option value="text">Texte brut</option>
        </select>

        <div className="w-px h-5 bg-[var(--sk-border)] mx-0.5" />

        {/* Bold / Italic */}
        <button
          type="button"
          onClick={() => applyToSelectedRange((c) => ({ ...c, bold: !activeCell.bold }))}
          title="Gras"
          aria-label="Gras"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            activeCell.bold
              ? 'bg-[#7D3C5C]/15 text-[#7D3C5C] dark:text-[#DF9EBE]'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <Bold className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => applyToSelectedRange((c) => ({ ...c, italic: !activeCell.italic }))}
          title="Italique"
          aria-label="Italique"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            activeCell.italic
              ? 'bg-[#7D3C5C]/15 text-[#7D3C5C] dark:text-[#DF9EBE]'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <Italic className="w-4 h-4" />
        </button>

        {/* Alignment */}
        {(
          [
            { id: 'left', icon: AlignLeft, label: 'Aligner à gauche' },
            { id: 'center', icon: AlignCenter, label: 'Centrer' },
            { id: 'right', icon: AlignRight, label: 'Aligner à droite' },
          ] as const
        ).map(({ id, icon: Icon, label }) => (
          <button
            key={id}
            type="button"
            onClick={() => applyToSelectedRange((c) => ({ ...c, align: id }))}
            title={label}
            aria-label={label}
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
              activeCell.align === id
                ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <Icon className="w-4 h-4" />
          </button>
        ))}

        {/* Cell background tint */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setBgMenuOpen((o) => !o)}
            title="Teinte de cellule"
            aria-label="Teinte de cellule"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Palette className="w-4 h-4" />
          </button>
          {bgMenuOpen && (
            <div className="absolute left-0 top-full mt-1.5 z-30 p-2 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-lg flex items-center gap-1.5">
              {CELL_BG_ORDER.map((bg: CellBg) => {
                const meta = CELL_BG_META[bg];
                const isSelected = (activeCell.bg ?? 'none') === bg;
                return (
                  <button
                    key={bg}
                    type="button"
                    onClick={() => {
                      applyToSelectedRange((c) => ({ ...c, bg }));
                      setBgMenuOpen(false);
                    }}
                    title={meta.label}
                    className={`w-6 h-6 rounded-full border flex items-center justify-center cursor-pointer ${
                      isSelected ? 'ring-2 ring-[#7D3C5C] border-black/30' : 'border-black/15'
                    }`}
                    style={{
                      backgroundColor: bg === 'none' ? 'var(--sk-surface)' : meta.swatch,
                    }}
                  >
                    {bg === 'none' ? (
                      <X className="w-3 h-3 text-[var(--sk-muted)]" />
                    ) : isSelected ? (
                      <Check className="w-3 h-3 text-neutral-800" />
                    ) : null}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="w-px h-5 bg-[var(--sk-border)] mx-0.5" />

        {/* Data bar toggle */}
        <button
          type="button"
          onClick={() => applyToSelectedRange((c) => ({ ...c, dataBar: !activeCell.dataBar }))}
          title="Afficher une barre de jauge visuelle dans les cellules numériques"
          className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            activeCell.dataBar
              ? 'bg-[#7D3C5C]/15 text-[#7D3C5C] dark:text-[#DF9EBE]'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <BarChartHorizontal className="w-3.5 h-3.5" />
          <span className="hidden xl:inline">Jauge</span>
        </button>

        {/* Conditional formatting popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setCondMenuOpen((o) => !o)}
            title="Mise en forme conditionnelle sur la colonne active"
            className={`inline-flex items-center gap-1 px-2.5 h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              colRulesForActive.length > 0
                ? 'bg-[#7D3C5C]/15 text-[#7D3C5C] dark:text-[#DF9EBE]'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Règles</span>
          </button>

          {condMenuOpen && (
            <div className="absolute left-0 top-full mt-1.5 z-30 w-72 p-3 rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] shadow-xl space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[var(--sk-ink)]">
                  Règles colonne {colIndexToLetter(activeCoord.col)}
                </span>
                <button
                  type="button"
                  onClick={() => setCondMenuOpen(false)}
                  className="text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {colRulesForActive.length > 0 && (
                <div className="space-y-1">
                  {colRulesForActive.map((rule) => (
                    <div
                      key={rule.id}
                      className="flex items-center justify-between px-2 py-1.5 rounded-lg bg-[var(--sk-bg)] text-xs"
                    >
                      <span className="text-[var(--sk-ink)]">
                        {rule.type === 'sign'
                          ? 'Positif en vert / Négatif en rouge'
                          : rule.type === 'gt'
                            ? `Supérieur à ${rule.threshold}`
                            : `Inférieur à ${rule.threshold}`}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeSheet((prev) => ({
                            ...prev,
                            conditionalRules: prev.conditionalRules.filter((r) => r.id !== rule.id),
                          }))
                        }
                        className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="space-y-2 pt-1 border-t border-[var(--sk-border)]">
                <select
                  value={condRuleType}
                  onChange={(e) => setCondRuleType(e.target.value as 'sign' | 'gt' | 'lt')}
                  className="w-full h-8 px-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs text-[var(--sk-ink)]"
                >
                  <option value="sign">Positif en vert / Négatif en rouge</option>
                  <option value="gt">Vert si supérieur au seuil</option>
                  <option value="lt">Rouge si inférieur au seuil</option>
                </select>
                {condRuleType !== 'sign' && (
                  <input
                    type="text"
                    value={condThreshold}
                    onChange={(e) => setCondThreshold(e.target.value)}
                    placeholder="Seuil numérique (ex : 100)"
                    className="w-full h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-xs text-[var(--sk-ink)]"
                  />
                )}
                <button
                  type="button"
                  onClick={handleAddConditionalRule}
                  className="w-full py-1.5 rounded-lg bg-[#7D3C5C] text-white text-xs font-semibold hover:opacity-95 cursor-pointer"
                >
                  Appliquer la règle
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sort A-Z / Z-A */}
        <button
          type="button"
          onClick={() => handleSortActiveColumn('asc')}
          title={`Trier la colonne ${colIndexToLetter(activeCoord.col)} (croissant)`}
          aria-label="Tri croissant"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
        >
          <ArrowUpAZ className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => handleSortActiveColumn('desc')}
          title={`Trier la colonne ${colIndexToLetter(activeCoord.col)} (décroissant)`}
          aria-label="Tri décroissant"
          className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
        >
          <ArrowDownZA className="w-4 h-4" />
        </button>

        {/* Quick filter toggle */}
        <button
          type="button"
          onClick={() => {
            setShowFilterBar((s) => !s);
            if (showFilterBar) setFilterText('');
          }}
          title="Filtrer les lignes"
          className={`w-8 h-8 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
            showFilterBar || filterText
              ? 'bg-[#7D3C5C]/15 text-[#7D3C5C] dark:text-[#DF9EBE]'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <Filter className="w-4 h-4" />
        </button>

        {/* Freeze header row */}
        <button
          type="button"
          onClick={() =>
            onChangeSheet((prev) => ({ ...prev, frozenHeader: !prev.frozenHeader }))
          }
          title={sheet.frozenHeader ? 'Ligne d’en-tête figée (cliquer pour libérer)' : 'Figer la 1re ligne'}
          className={`inline-flex items-center gap-1 px-2 h-8 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
            sheet.frozenHeader
              ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
              : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
          }`}
        >
          <Lock className="w-3.5 h-3.5" />
          <span className="hidden 2xl:inline">En-tête figé</span>
        </button>

        <div className="w-px h-5 bg-[var(--sk-border)] mx-0.5" />

        {/* Add row / col */}
        <button
          type="button"
          onClick={() =>
            onChangeSheet((prev) => ({ ...prev, rowCount: Math.min(200, prev.rowCount + 5) }))
          }
          title="Ajouter 5 lignes"
          className="inline-flex items-center gap-1 px-2 h-8 rounded-lg text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Lignes</span>
        </button>
        <button
          type="button"
          onClick={() =>
            onChangeSheet((prev) => ({ ...prev, colCount: Math.min(36, prev.colCount + 1) }))
          }
          title="Ajouter une colonne"
          className="inline-flex items-center gap-1 px-2 h-8 rounded-lg text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Col.</span>
        </button>

        {/* Smart CSV cleaner */}
        <button
          type="button"
          onClick={handleRunSmartCleaner}
          title="Nettoyer les doublons, lignes vides, espaces et montants texte (12,50 €)"
          className="ml-auto inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium text-[var(--sk-ink)] whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#7D3C5C]" />
          <span>Nettoyer</span>
        </button>
      </div>

      {/* Optional live filter bar */}
      {showFilterBar && (
        <div className="px-3 py-1.5 border-b border-[var(--sk-border)] bg-[var(--sk-bg)]/60 flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
          <input
            type="text"
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filtrer les lignes contenant…"
            autoFocus
            className="flex-1 bg-transparent text-xs text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none"
          />
          {filterText && (
            <span className="text-[11px] text-[var(--sk-muted)] tabular-nums">
              {visibleRowIndices.length - (sheet.frozenHeader ? 1 : 0)} ligne(s)
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setFilterText('');
              setShowFilterBar(false);
            }}
            className="text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Row 2: Formula Bar (fx) */}
      <div className="px-3 py-1.5 border-b border-[var(--sk-border)] bg-[var(--sk-bg)]/40 flex flex-wrap items-center gap-2">
        <div className="w-16 h-7 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] flex items-center justify-center font-mono text-xs font-semibold text-[var(--sk-ink)] tabular-nums shrink-0">
          {selectionSummary.rangeLabel}
        </div>

        <div className="flex items-center gap-1.5 flex-1 min-w-[200px] h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] focus-within:border-[#7D3C5C]">
          <Sigma className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
          <input
            type="text"
            aria-label="Barre de formule"
            value={editingCoord ? editDraft : activeCell.raw}
            onFocus={() => {
              if (!editingCoord && activeCell.format !== 'checkbox') {
                setEditingCoord(activeCoord);
                setEditDraft(activeCell.raw);
              }
            }}
            onChange={(e) => {
              if (editingCoord) {
                setEditDraft(e.target.value);
              } else {
                commitEdit(activeCoord, e.target.value);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                finishEditing({ dRow: 1, dCol: 0 });
              } else if (e.key === 'Escape') {
                e.preventDefault();
                setEditingCoord(null);
              }
            }}
            placeholder="Saisissez une valeur ou une formule (=SOMME(C2:C8))…"
            className="flex-1 bg-transparent font-mono text-xs text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/60 focus:outline-none"
          />
          {activeEval?.error && (
            <span className="text-[11px] font-mono text-red-600 dark:text-red-400 shrink-0">
              {activeEval.error}
            </span>
          )}
        </div>

        {/* Quick Formula helpers */}
        <div className="hidden md:flex items-center gap-1">
          {(['SOMME', 'MOYENNE', 'SI', 'NB.SI'] as const).map((fn) => (
            <button
              key={fn}
              type="button"
              onClick={() => handleInsertQuickFormula(fn)}
              title={`Insérer =${fn}(…)`}
              className="px-2 h-7 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] font-mono text-[11px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              ={fn}
            </button>
          ))}
          <button
            type="button"
            onClick={clearSelectedRange}
            title="Effacer les cellules sélectionnées"
            aria-label="Effacer la sélection"
            className="w-7 h-7 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Scrollable Grid Canvas */}
      <div
        ref={gridContainerRef}
        tabIndex={0}
        onKeyDown={handleGridKeyDown}
        onPaste={(e) => {
          if (editingCoord) return;
          const text = e.clipboardData?.getData('text/plain');
          if (text) {
            e.preventDefault();
            handlePasteText(text);
          }
        }}
        className="overflow-auto max-h-[60vh] min-h-[360px] focus:outline-none select-none"
      >
        <table className="border-collapse table-fixed w-max min-w-full text-[13px]">
          <thead className="sticky top-0 z-20">
            <tr>
              <th className="w-11 min-w-[44px] h-8 border-r border-b border-[var(--sk-border)] bg-[var(--sk-surface-muted)] text-[11px] font-mono text-[var(--sk-muted)] sticky left-0 z-30" />
              {Array.from({ length: sheet.colCount }, (_, col) => {
                const width = sheet.colWidths[col] ?? DEFAULT_COL_WIDTH;
                const isColSelected = col >= normSel.cMin && col <= normSel.cMax;
                return (
                  <th
                    key={col}
                    style={{ width: `${width}px`, minWidth: `${width}px` }}
                    onClick={() =>
                      setSelection({
                        start: { row: 0, col },
                        end: { row: sheet.rowCount - 1, col },
                      })
                    }
                    className={`relative h-8 px-2 border-r border-b border-[var(--sk-border)] text-center font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                      isColSelected
                        ? 'bg-[#7D3C5C]/15 text-[#7D3C5C] dark:text-[#DF9EBE]'
                        : 'bg-[var(--sk-surface-muted)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                    }`}
                  >
                    {colIndexToLetter(col)}
                    <span
                      role="separator"
                      aria-orientation="vertical"
                      onClick={(e) => e.stopPropagation()}
                      onMouseDown={(e: ReactMouseEvent<HTMLSpanElement>) => {
                        e.stopPropagation();
                        e.preventDefault();
                        resizingRef.current = { col, startX: e.clientX, startWidth: width };
                      }}
                      className="absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-[#7D3C5C]/50"
                    />
                  </th>
                );
              })}
            </tr>
          </thead>

          <tbody>
            {visibleRowIndices.map((row) => {
              const isRowSelected = row >= normSel.rMin && row <= normSel.rMax;
              const isFrozenRow = sheet.frozenHeader && row === 0;

              return (
                <tr
                  key={row}
                  className={isFrozenRow ? 'sticky top-8 z-10 shadow-[0_1px_0_var(--sk-border-strong)]' : ''}
                >
                  <th
                    onClick={() =>
                      setSelection({
                        start: { row, col: 0 },
                        end: { row, col: sheet.colCount - 1 },
                      })
                    }
                    className={`w-11 min-w-[44px] h-9 border-r border-b border-[var(--sk-border)] text-center font-mono text-[11px] tabular-nums sticky left-0 z-10 cursor-pointer ${
                      isRowSelected
                        ? 'bg-[#7D3C5C]/15 text-[#7D3C5C] dark:text-[#DF9EBE] font-semibold'
                        : 'bg-[var(--sk-surface-muted)] text-[var(--sk-muted)] font-normal'
                    }`}
                  >
                    {row + 1}
                  </th>

                  {Array.from({ length: sheet.colCount }, (_, col) => {
                    const key = coordToKey(row, col);
                    const cell = sheet.cells[key];
                    const ev = evaluated.get(key);
                    const isActive = activeCoord.row === row && activeCoord.col === col;
                    const inSelection =
                      row >= normSel.rMin &&
                      row <= normSel.rMax &&
                      col >= normSel.cMin &&
                      col <= normSel.cMax;
                    const isEditingHere =
                      editingCoord !== null &&
                      editingCoord.row === row &&
                      editingCoord.col === col;

                    const bgClass =
                      cell?.bg && cell.bg !== 'none'
                        ? CELL_BG_META[cell.bg].className
                        : isFrozenRow
                          ? 'bg-[var(--sk-surface)]'
                          : 'bg-[var(--sk-surface)]';

                    const condClass = getConditionalClass(row, col, ev?.numericValue ?? null);
                    const isNumeric = ev?.numericValue !== null && ev?.numericValue !== undefined;
                    const resolvedAlign =
                      cell?.align ?? (cell?.format === 'checkbox' ? 'center' : isNumeric ? 'right' : 'left');
                    const alignClass =
                      resolvedAlign === 'right'
                        ? 'text-right'
                        : resolvedAlign === 'center'
                          ? 'text-center'
                          : 'text-left';

                    const maxForBar = cell?.dataBar ? colMaxValues.get(col) : undefined;
                    const barPct =
                      maxForBar && ev?.numericValue !== null && ev?.numericValue !== undefined
                        ? Math.min(100, Math.round((Math.abs(ev.numericValue) / maxForBar) * 100))
                        : 0;

                    return (
                      <td
                        key={col}
                        onMouseDown={(e) => {
                          if (isEditingHere) return;
                          if (editingCoord) {
                            commitEdit(editingCoord, editDraft);
                            setEditingCoord(null);
                          }
                          if (e.shiftKey) {
                            setSelection((prev) => ({ start: prev.start, end: { row, col } }));
                          } else {
                            setSelection({ start: { row, col }, end: { row, col } });
                            setIsDragging(true);
                          }
                          gridContainerRef.current?.focus();
                        }}
                        onMouseEnter={() => {
                          if (isDragging) {
                            setSelection((prev) => ({ start: prev.start, end: { row, col } }));
                          }
                        }}
                        onDoubleClick={() => startEditing({ row, col })}
                        className={`relative h-9 px-2.5 border-r border-b border-[var(--sk-border)] overflow-hidden whitespace-nowrap tabular-nums ${bgClass} ${condClass} ${alignClass} ${
                          cell?.bold ? 'font-semibold' : ''
                        } ${cell?.italic ? 'italic' : ''} ${
                          inSelection && !isActive ? 'bg-[#7D3C5C]/10 dark:bg-[#7D3C5C]/20' : ''
                        } ${isActive ? 'ring-2 ring-inset ring-[#7D3C5C] z-10' : ''}`}
                      >
                        {/* Proportional inline visual data bar */}
                        {barPct > 0 && !isEditingHere && (
                          <span
                            aria-hidden="true"
                            style={{ width: `${barPct}%` }}
                            className="pointer-events-none absolute left-0 top-1 bottom-1 bg-[#7D3C5C]/14 dark:bg-[#7D3C5C]/28 rounded-r-sm"
                          />
                        )}

                        {isEditingHere ? (
                          <input
                            ref={cellInputRef}
                            type="text"
                            value={editDraft}
                            onChange={(e) => setEditDraft(e.target.value)}
                            onBlur={() => finishEditing()}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                finishEditing({ dRow: 1, dCol: 0 });
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                finishEditing({ dRow: 0, dCol: e.shiftKey ? -1 : 1 });
                              } else if (e.key === 'Escape') {
                                e.preventDefault();
                                setEditingCoord(null);
                                gridContainerRef.current?.focus();
                              }
                            }}
                            className="w-full h-full bg-transparent text-[13px] font-mono text-[var(--sk-ink)] focus:outline-none"
                          />
                        ) : cell?.format === 'checkbox' ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const nextVal = isTruthyBooleanRaw(cell.raw) ? 'FALSE' : 'TRUE';
                              commitEdit({ row, col }, nextVal);
                            }}
                            aria-label={isTruthyBooleanRaw(cell.raw) ? 'Décocher' : 'Cocher'}
                            className="inline-flex items-center justify-center w-6 h-6 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer relative z-10"
                          >
                            {isTruthyBooleanRaw(cell.raw) ? (
                              <CheckSquare className="w-4 h-4 text-[#7D3C5C] dark:text-[#DF9EBE]" />
                            ) : (
                              <Square className="w-4 h-4 text-[var(--sk-muted)]" />
                            )}
                          </button>
                        ) : (
                          <span
                            className={`relative z-10 block truncate ${
                              ev?.error ? 'text-red-600 dark:text-red-400 font-mono text-xs' : ''
                            }`}
                          >
                            {ev?.display ?? ''}
                          </span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Instant Selection Summary Bar */}
      <div className="px-3.5 py-2 border-t border-[var(--sk-border)] bg-[var(--sk-surface-muted)]/60 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--sk-muted)] tabular-nums">
        <div className="flex items-center gap-2">
          <span className="font-mono font-medium text-[var(--sk-ink)]">
            {selectionSummary.rangeLabel}
          </span>
          <span aria-hidden="true">·</span>
          <span>{selectionSummary.nonEmpty} remplie{selectionSummary.nonEmpty > 1 ? 's' : ''}</span>
        </div>

        {selectionSummary.count > 0 ? (
          <div className="flex flex-wrap items-center gap-3 font-mono text-[12px]">
            <span>
              Somme :{' '}
              <strong className="text-[var(--sk-ink)] font-semibold">
                {formatCellValue(selectionSummary.sum, selectionSummary.fmt)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Moy. :{' '}
              <strong className="text-[var(--sk-ink)] font-semibold">
                {formatCellValue(selectionSummary.avg, selectionSummary.fmt)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Min :{' '}
              <strong className="text-[var(--sk-ink)] font-semibold">
                {formatCellValue(selectionSummary.min, selectionSummary.fmt)}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Max :{' '}
              <strong className="text-[var(--sk-ink)] font-semibold">
                {formatCellValue(selectionSummary.max, selectionSummary.fmt)}
              </strong>
            </span>
          </div>
        ) : (
          <span className="text-[11px]">
            Sélectionnez plusieurs chiffres pour voir Somme, Moyenne, Min et Max instantanément.
          </span>
        )}
      </div>
    </div>
  );
}
