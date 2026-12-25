import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Anchor,
  Bold,
  BookOpen,
  Camera,
  Check,
  Eye,
  Files,
  Hash,
  Highlighter,
  History,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  Quote,
  Redo2,
  RotateCcw,
  Ruler,
  Search,
  SlidersHorizontal,
  Strikethrough,
  Table,
  Trash2,
  Underline,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import { FontPicker } from '../../components/FontPicker';
import { resolveSkouarFont, type SkouarFontDef } from '../../core/fonts';
import { analyzeFrenchStyle } from './analysis';
import {
  LORE_CATEGORY_LABELS,
  LORE_FIELDS_BY_CATEGORY,
  type PageNumberFormat,
  type PageNumberPosition,
  type PlumeLoreSheet,
  type PlumePageLayout,
  type PlumeSnapshot,
} from './types';

interface RichEditorProps {
  docKey: string; // changes when switching doc/chapter or restoring snapshot
  title: string;
  onChangeTitle: (next: string) => void;
  html: string;
  onChangeHtml: (nextHtml: string) => void;
  layout: PlumePageLayout;
  onChangeLayout: (patch: Partial<PlumePageLayout>) => void;
  snapshots: PlumeSnapshot[];
  onCreateSnapshot: (label: string) => void;
  onRestoreSnapshot: (snap: PlumeSnapshot) => void;
  onDeleteSnapshot: (snapId: string) => void;
  loreSheets?: PlumeLoreSheet[];
  onQuickAddLore?: () => void;
  subtitleSlot?: React.ReactNode;
  focusMode: boolean;
  onToggleFocusMode: () => void;
  onPageCountChange?: (count: number) => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
}

type SidePanelMode = null | 'relecture' | 'snapshots' | 'lore';

type LinkPopoverMode = 'web' | 'anchor' | 'create-anchor';

interface DocAnchorTarget {
  id: string;
  label: string;
  kind: 'heading' | 'anchor';
}

const HIGHLIGHT_SWATCHES = [
  { hex: '#FEF08A', label: 'Jaune fluo' },
  { hex: '#FDE68A', label: 'Ambre doux' },
  { hex: '#BBF7D0', label: 'Menthe' },
  { hex: '#BAE6FD', label: 'Bleu ciel' },
  { hex: '#DDD6FE', label: 'Lavande' },
  { hex: '#FBCFE8', label: 'Rose pastel' },
  { hex: '#FED7AA', label: 'Pêche' },
  { hex: '#E2E8F0', label: 'Gris clair' },
  { hex: 'transparent', label: 'Aucun surlignage' },
];

const TEXT_SWATCHES = [
  { hex: '#15221E', label: 'Encre noire' },
  { hex: '#475569', label: 'Ardoise' },
  { hex: '#176B5E', label: 'Vert forêt' },
  { hex: '#059669', label: 'Émeraude' },
  { hex: '#1E3A8A', label: 'Bleu marine' },
  { hex: '#2563EB', label: 'Bleu roi' },
  { hex: '#6D28D9', label: 'Indigo' },
  { hex: '#9D174D', label: 'Prune' },
  { hex: '#B91C1C', label: 'Rouge carmin' },
  { hex: '#C2410C', label: 'Terracotta' },
  { hex: '#B45309', label: 'Ocre ambre' },
  { hex: '#713F12', label: 'Chocolat' },
];

const FONT_SIZE_PRESETS = [10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 28, 32, 36, 48];

function computePopoverPos(
  el: HTMLElement | null,
  panelW: number,
  panelH: number,
  align: 'left' | 'right' = 'left',
): { top: number; left: number } {
  if (!el) return { top: 88, left: 16 };
  const rect = el.getBoundingClientRect();
  const rawLeft = align === 'right' ? rect.right - panelW : rect.left;
  const left = Math.max(8, Math.min(window.innerWidth - panelW - 8, rawLeft));
  const spaceBelow = window.innerHeight - rect.bottom - 12;
  const top =
    spaceBelow >= Math.min(panelH, 260)
      ? rect.bottom + 6
      : Math.max(8, window.innerHeight - panelH - 12);
  return { top, left };
}

// A4 visual sheet geometry (96 DPI equivalent)
const A4_PAGE_H = 1123;
const A4_PAGE_GAP = 28;
const A4_STRIDE = A4_PAGE_H + A4_PAGE_GAP;
const A4_MARGIN_TOP = 64;
const A4_MARGIN_BOTTOM = 64;
const A4_PRINTABLE_H = A4_PAGE_H - A4_MARGIN_TOP - A4_MARGIN_BOTTOM;

function formatPageNumberLabel(
  pageNumber: number,
  totalPages: number,
  format: PageNumberFormat,
): string {
  if (format === 'simple') return `${pageNumber}`;
  if (format === 'page-label') return `Page ${pageNumber}`;
  return `${pageNumber} / ${totalPages}`;
}

function formatTimeShort(ts: number): string {
  return new Date(ts).toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function slugifyAnchor(label: string): string {
  const base = label
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return base || 'section';
}

export function RichEditor({
  docKey,
  title,
  onChangeTitle,
  html,
  onChangeHtml,
  layout,
  onChangeLayout,
  snapshots,
  onCreateSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
  loreSheets,
  onQuickAddLore,
  subtitleSlot,
  focusMode,
  onToggleFocusMode,
  onPageCountChange,
  onNotify,
}: RichEditorProps) {
  const editorRef = useRef<HTMLDivElement | null>(null);
  const pageStackRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const lastEmittedHtmlRef = useRef<string>(html);
  const savedRangeRef = useRef<Range | null>(null);
  const activeCellRef = useRef<HTMLTableCellElement | null>(null);
  const appliedPushesRef = useRef<Map<number, number>>(new Map());
  const paginationRafRef = useRef<number | null>(null);
  const colorBtnRef = useRef<HTMLButtonElement | null>(null);
  const linkBtnRef = useRef<HTMLButtonElement | null>(null);
  const tableBtnRef = useRef<HTMLButtonElement | null>(null);
  const layoutBtnRef = useRef<HTMLButtonElement | null>(null);

  const [pageCount, setPageCount] = useState(1);
  const [paginationCss, setPaginationCss] = useState('');

  const [sidePanel, setSidePanel] = useState<SidePanelMode>(null);
  const [showFindBar, setShowFindBar] = useState(false);
  const [findQuery, setFindQuery] = useState('');
  const [replaceValue, setReplaceValue] = useState('');
  const [showColorMenu, setShowColorMenu] = useState(false);
  const [showLayoutMenu, setShowLayoutMenu] = useState(false);
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number }>({ top: 88, left: 16 });
  const [lastTextColor, setLastTextColor] = useState('#176B5E');
  const [lastHighlightColor, setLastHighlightColor] = useState('#FEF08A');

  // Links & Anchors popover state
  const [showLinkPopover, setShowLinkPopover] = useState(false);
  const [linkMode, setLinkMode] = useState<LinkPopoverMode>('web');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('https://');
  const [anchorTargetId, setAnchorTargetId] = useState('');
  const [newAnchorName, setNewAnchorName] = useState('');
  const [docTargets, setDocTargets] = useState<DocAnchorTarget[]>([]);

  // Table creator & contextual editor state
  const [showTablePopover, setShowTablePopover] = useState(false);
  const [tableCols, setTableCols] = useState(3);
  const [tableRows, setTableRows] = useState(3);
  const [tableHasHeader, setTableHasHeader] = useState(true);
  const [inTable, setInTable] = useState(false);

  const [snapDraft, setSnapDraft] = useState('');
  const [loreSearch, setLoreSearch] = useState('');

  const paginationMode = layout.paginationMode ?? 'pages';
  const pageNumbers: PageNumberPosition = layout.pageNumbers ?? 'bottom-center';
  const pageNumberFormat: PageNumberFormat = layout.pageNumberFormat ?? 'of-total';
  const resolvedFont = useMemo(() => resolveSkouarFont(layout.fontFamily), [layout.fontFamily]);

  // Synchronize HTML into contentEditable when switching document/chapter, external update, or pagination mode remount
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    el.innerHTML = html || '<p></p>';
    lastEmittedHtmlRef.current = html;
    savedRangeRef.current = null;
    activeCellRef.current = null;
    appliedPushesRef.current = new Map();
    setPaginationCss('');
    setInTable(false);
  }, [docKey, paginationMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keyboard shortcuts: Ctrl+F / Ctrl+H for Find & Replace, Escape to close popovers/focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'f' || e.key.toLowerCase() === 'h')) {
        e.preventDefault();
        setShowFindBar(true);
      } else if (e.key === 'Escape') {
        setShowColorMenu(false);
        setShowLayoutMenu(false);
        setShowLinkPopover(false);
        setShowTablePopover(false);
        if (focusMode) onToggleFocusMode();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [focusMode, onToggleFocusMode]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const next = el.innerHTML;
    lastEmittedHtmlRef.current = next;
    onChangeHtml(next);
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    const el = editorRef.current;
    if (!sel || !el || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (el.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  };

  const restoreSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel) return;
    if (savedRangeRef.current && el.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    } else {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);
    }
  };

  const refreshActiveTableCell = () => {
    const el = editorRef.current;
    const sel = window.getSelection();
    if (!el || !sel || sel.rangeCount === 0) {
      activeCellRef.current = null;
      setInTable(false);
      return;
    }
    const anchor = sel.anchorNode;
    if (!anchor || !el.contains(anchor)) {
      activeCellRef.current = null;
      setInTable(false);
      return;
    }
    const baseEl = anchor.nodeType === Node.ELEMENT_NODE ? (anchor as Element) : anchor.parentElement;
    const cell = baseEl?.closest('td, th') as HTMLTableCellElement | null;
    if (cell && el.contains(cell)) {
      activeCellRef.current = cell;
      setInTable(true);
    } else {
      activeCellRef.current = null;
      setInTable(false);
    }
  };

  // Non-destructive A4 visual pagination engine (uses dynamic :nth-child CSS rules so innerHTML & undo stack stay 100% pure)
  const schedulePagination = () => {
    if (paginationRafRef.current !== null) {
      window.cancelAnimationFrame(paginationRafRef.current);
    }
    paginationRafRef.current = window.requestAnimationFrame(() => {
      paginationRafRef.current = null;
      if (paginationMode !== 'pages') {
        appliedPushesRef.current = new Map();
        setPaginationCss((prev) => (prev === '' ? prev : ''));
        setPageCount((prev) => (prev === 1 ? prev : 1));
        return;
      }

      const stackEl = pageStackRef.current;
      const edEl = editorRef.current;
      if (!stackEl || !edEl) return;

      const stackTop = stackEl.getBoundingClientRect().top;
      const children = Array.from(edEl.children) as HTMLElement[];

      let oldCumShift = 0;
      let newCumShift = 0;
      let maxBottom = 0;
      let forceAfterBreakPage = -1;
      const nextPushes = new Map<number, number>();

      for (let i = 0; i < children.length; i += 1) {
        const nth = i + 1;
        const child = children[i];
        const prevPush = appliedPushesRef.current.get(nth) ?? 0;
        const rect = child.getBoundingClientRect();
        const renderedTop = rect.top - stackTop;
        const naturalTop = renderedTop - oldCumShift - prevPush;
        oldCumShift += prevPush;

        const candidateTop = naturalTop + newCumShift;
        const childH = rect.height;
        const pageIdx = Math.max(0, Math.floor(candidateTop / A4_STRIDE));
        const pagePrintableBottom = pageIdx * A4_STRIDE + A4_PAGE_H - A4_MARGIN_BOTTOM;
        const isManualBreak = child.getAttribute('data-plume-page-break') === 'true';

        let push = 0;
        if (forceAfterBreakPage >= 0) {
          const targetTop = (forceAfterBreakPage + 1) * A4_STRIDE + A4_MARGIN_TOP;
          if (candidateTop < targetTop) {
            push = Math.ceil(targetTop - candidateTop);
          }
          forceAfterBreakPage = -1;
        } else if (
          !isManualBreak &&
          candidateTop + childH > pagePrintableBottom &&
          childH < A4_PRINTABLE_H
        ) {
          const targetTop = (pageIdx + 1) * A4_STRIDE + A4_MARGIN_TOP;
          push = Math.max(0, Math.ceil(targetTop - candidateTop));
        }

        if (push > 0) {
          nextPushes.set(nth, push);
          newCumShift += push;
        }

        const placedTop = candidateTop + push;
        if (isManualBreak) {
          forceAfterBreakPage = Math.max(0, Math.floor(placedTop / A4_STRIDE));
        }
        maxBottom = Math.max(maxBottom, placedTop + childH);
      }

      const editorNaturalBottom =
        edEl.getBoundingClientRect().bottom - stackTop - oldCumShift + newCumShift;
      const finalBottom = Math.max(maxBottom, editorNaturalBottom);
      const nextPageCount = Math.max(1, Math.ceil((finalBottom + A4_MARGIN_BOTTOM) / A4_STRIDE));

      const nextCss = Array.from(nextPushes.entries())
        .map(([nth, px]) => `#plume-paginated-editor > :nth-child(${nth}) { margin-top: ${px}px !important; }`)
        .join('\n');

      appliedPushesRef.current = nextPushes;
      setPaginationCss((prev) => (prev === nextCss ? prev : nextCss));
      setPageCount((prev) => (prev === nextPageCount ? prev : nextPageCount));
    });
  };

  useEffect(() => {
    schedulePagination();
    const edEl = editorRef.current;
    if (!edEl || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => schedulePagination());
    ro.observe(edEl);
    if (document.fonts?.ready) {
      void document.fonts.ready.then(() => schedulePagination());
    }
    return () => {
      ro.disconnect();
      if (paginationRafRef.current !== null) {
        window.cancelAnimationFrame(paginationRafRef.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    docKey,
    html,
    title,
    paginationMode,
    layout.fontFamily,
    layout.fontSize,
    layout.lineHeight,
    layout.margins,
  ]);

  useEffect(() => {
    onPageCountChange?.(pageCount);
  }, [pageCount, onPageCountChange]);

  const runCmd = (command: string, value?: string) => {
    editorRef.current?.focus();
    document.execCommand(command, false, value);
    emitChange();
  };

  const applyHeading = (tag: string) => {
    editorRef.current?.focus();
    document.execCommand('formatBlock', false, tag);
    emitChange();
  };

  const hasNonEmptyEditorSelection = (): boolean => {
    const el = editorRef.current;
    if (!el) return false;
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && !sel.isCollapsed) {
      if (el.contains(sel.getRangeAt(0).commonAncestorContainer)) return true;
    }
    if (
      savedRangeRef.current &&
      !savedRangeRef.current.collapsed &&
      el.contains(savedRangeRef.current.commonAncestorContainer)
    ) {
      return true;
    }
    return false;
  };

  const applyFontChoice = (font: SkouarFontDef, forceDocumentWide = false) => {
    if (!forceDocumentWide && hasNonEmptyEditorSelection()) {
      restoreSelection();
      document.execCommand('styleWithCSS', false, 'true');
      document.execCommand('fontName', false, font.cssFamily);
      emitChange();
      onNotify(`Police « ${font.name} » appliquée à la sélection.`, 'info');
    } else {
      onChangeLayout({ fontFamily: font.id });
    }
  };

  const applyFontSizeChoice = (sizePx: number) => {
    const clamped = Math.max(10, Math.min(48, Math.round(sizePx)));
    if (hasNonEmptyEditorSelection()) {
      restoreSelection();
      const el = editorRef.current;
      if (el) {
        document.execCommand('styleWithCSS', false, 'false');
        document.execCommand('fontSize', false, '7');
        el.querySelectorAll('font[size="7"]').forEach((node) => {
          const span = document.createElement('span');
          span.style.fontSize = `${clamped}px`;
          while (node.firstChild) {
            span.appendChild(node.firstChild);
          }
          node.replaceWith(span);
        });
        emitChange();
      }
    } else {
      onChangeLayout({ fontSize: clamped });
    }
  };

  const insertPageBreak = () => {
    restoreSelection();
    document.execCommand(
      'insertHTML',
      false,
      `<div data-plume-page-break="true" contenteditable="false" class="my-3 flex items-center gap-2 select-none text-[10px] font-mono-tabular uppercase tracking-wider text-[var(--sk-muted)]"><span class="flex-1 border-t border-dashed border-[var(--sk-border-strong)]"></span><span>Saut de page</span><span class="flex-1 border-t border-dashed border-[var(--sk-border-strong)]"></span></div><p><br></p>`,
    );
    emitChange();
    onNotify('Saut de page inséré.', 'info');
  };

  const insertImageFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        editorRef.current?.focus();
        document.execCommand(
          'insertHTML',
          false,
          `<p><img src="${reader.result}" alt="${file.name.replace(/"/g, '')}" style="max-width:100%;height:auto;border-radius:6px;margin:8px 0;" /></p>`,
        );
        emitChange();
      }
    };
    reader.readAsDataURL(file);
  };

  const applyTextColor = (hex: string) => {
    restoreSelection();
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('foreColor', false, hex);
    emitChange();
    setLastTextColor(hex);
  };

  const applyHighlightColor = (hex: string) => {
    restoreSelection();
    document.execCommand('styleWithCSS', false, 'true');
    document.execCommand('hiliteColor', false, hex);
    emitChange();
    if (hex !== 'transparent') {
      setLastHighlightColor(hex);
    }
  };

  const openColorMenu = () => {
    saveSelection();
    setPopoverPos(computePopoverPos(colorBtnRef.current, 272, 280, 'left'));
    setShowColorMenu((v) => !v);
    setShowLayoutMenu(false);
    setShowLinkPopover(false);
    setShowTablePopover(false);
  };

  const openLayoutMenu = () => {
    setPopoverPos(computePopoverPos(layoutBtnRef.current, 304, 480, 'right'));
    setShowLayoutMenu((v) => !v);
    setShowColorMenu(false);
    setShowLinkPopover(false);
    setShowTablePopover(false);
  };

  const openTablePopover = () => {
    saveSelection();
    setPopoverPos(computePopoverPos(tableBtnRef.current, 256, 220, 'left'));
    setShowTablePopover((v) => !v);
    setShowLinkPopover(false);
    setShowColorMenu(false);
    setShowLayoutMenu(false);
  };

  const handleInsertTable = (e: React.FormEvent) => {
    e.preventDefault();
    const cols = Math.max(1, Math.min(8, Math.round(tableCols)));
    const rows = Math.max(1, Math.min(15, Math.round(tableRows)));

    const headerHtml = tableHasHeader
      ? `<thead><tr>${Array.from({ length: cols }, (_, i) => `<th>Colonne ${i + 1}</th>`).join('')}</tr></thead>`
      : '';
    const bodyRowsHtml = Array.from(
      { length: rows },
      () => `<tr>${Array.from({ length: cols }, () => '<td>&nbsp;</td>').join('')}</tr>`,
    ).join('');

    const tableHtml = `<table>${headerHtml}<tbody>${bodyRowsHtml}</tbody></table><p></p>`;
    restoreSelection();
    document.execCommand('insertHTML', false, tableHtml);
    emitChange();
    setShowTablePopover(false);
    onNotify(
      `Tableau ${cols} × ${rows}${tableHasHeader ? ' (avec en-tête)' : ''} inséré.`,
      'success',
    );
  };

  const addTableRow = (position: 'before' | 'after') => {
    const cell = activeCellRef.current;
    const row = cell?.closest('tr');
    const table = cell?.closest('table');
    if (!cell || !row || !table) return;

    const colCount = Math.max(1, row.cells.length);
    const inThead = row.parentElement?.tagName === 'THEAD';
    const newRow = document.createElement('tr');
    for (let i = 0; i < colCount; i += 1) {
      const td = document.createElement('td');
      td.innerHTML = '&nbsp;';
      newRow.appendChild(td);
    }

    if (inThead) {
      let tbody = table.tBodies[0];
      if (!tbody) {
        tbody = document.createElement('tbody');
        table.appendChild(tbody);
      }
      tbody.insertBefore(newRow, tbody.firstChild);
    } else if (position === 'before') {
      row.parentNode?.insertBefore(newRow, row);
    } else {
      row.parentNode?.insertBefore(newRow, row.nextSibling);
    }
    emitChange();
  };

  const deleteTableRow = () => {
    const cell = activeCellRef.current;
    const row = cell?.closest('tr');
    const table = cell?.closest('table');
    if (!cell || !row || !table) return;

    if (table.rows.length <= 1) {
      table.remove();
      activeCellRef.current = null;
      setInTable(false);
    } else {
      row.remove();
      activeCellRef.current = null;
      setInTable(false);
    }
    emitChange();
  };

  const addTableCol = (position: 'before' | 'after') => {
    const cell = activeCellRef.current;
    const table = cell?.closest('table');
    if (!cell || !table) return;

    const colIdx = cell.cellIndex;
    const insertIdx = position === 'before' ? colIdx : colIdx + 1;

    Array.from(table.rows).forEach((r) => {
      const isHeaderRow = r.parentElement?.tagName === 'THEAD';
      const newCell = document.createElement(isHeaderRow ? 'th' : 'td');
      newCell.innerHTML = isHeaderRow ? `Colonne ${r.cells.length + 1}` : '&nbsp;';
      const refCell = r.cells[insertIdx] ?? null;
      r.insertBefore(newCell, refCell);
    });
    emitChange();
  };

  const deleteTableCol = () => {
    const cell = activeCellRef.current;
    const table = cell?.closest('table');
    if (!cell || !table) return;

    const colIdx = cell.cellIndex;
    const maxCols = Math.max(...Array.from(table.rows).map((r) => r.cells.length));
    if (maxCols <= 1) {
      table.remove();
      activeCellRef.current = null;
      setInTable(false);
    } else {
      Array.from(table.rows).forEach((r) => {
        if (r.cells[colIdx]) r.deleteCell(colIdx);
      });
      activeCellRef.current = null;
      setInTable(false);
    }
    emitChange();
  };

  const deleteActiveTable = () => {
    const table = activeCellRef.current?.closest('table');
    if (!table) return;
    table.remove();
    activeCellRef.current = null;
    setInTable(false);
    emitChange();
    onNotify('Tableau supprimé.', 'info');
  };

  const scanDocumentTargets = (): DocAnchorTarget[] => {
    const el = editorRef.current;
    if (!el) return [];
    const found: DocAnchorTarget[] = [];
    const usedIds = new Set<string>();
    let mutated = false;

    const nodes = el.querySelectorAll('h1, h2, h3, [data-plume-anchor="true"]');
    nodes.forEach((node, index) => {
      const isNamedAnchor = node.getAttribute('data-plume-anchor') === 'true';
      const rawText = (node.textContent ?? '').replace(/^#/, '').trim();
      if (!rawText) return;

      let id = node.getAttribute('id')?.trim() ?? '';
      if (!id || usedIds.has(id)) {
        id = `ancre-${slugifyAnchor(rawText)}-${index + 1}`;
        node.setAttribute('id', id);
        mutated = true;
      }
      usedIds.add(id);
      found.push({
        id,
        label: rawText.slice(0, 60),
        kind: isNamedAnchor ? 'anchor' : 'heading',
      });
    });

    if (mutated) emitChange();
    return found;
  };

  const openLinkPopover = () => {
    saveSelection();
    setPopoverPos(computePopoverPos(linkBtnRef.current, 320, 290, 'left'));
    const selText = window.getSelection()?.toString().trim() ?? '';
    const targets = scanDocumentTargets();
    setDocTargets(targets);
    setAnchorTargetId(targets[0]?.id ?? '');
    setLinkLabel(selText);
    setNewAnchorName(selText);
    setShowLinkPopover((v) => !v);
    setShowTablePopover(false);
    setShowColorMenu(false);
    setShowLayoutMenu(false);
  };

  const handleLinkSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (linkMode === 'web') {
      const rawUrl = linkUrl.trim();
      if (!rawUrl || rawUrl === 'https://') return;
      const finalUrl =
        /^(https?:\/\/|mailto:|tel:|#)/i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
      const displayLabel = linkLabel.trim() || rawUrl;
      restoreSelection();
      document.execCommand(
        'insertHTML',
        false,
        `<a href="${escapeHtml(finalUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(displayLabel)}</a>&nbsp;`,
      );
      emitChange();
      setShowLinkPopover(false);
      setLinkUrl('https://');
      setLinkLabel('');
      return;
    }

    if (linkMode === 'anchor') {
      if (!anchorTargetId) {
        onNotify('Ajoutez d’abord un titre (H1–H3) ou une ancre dans le document.', 'info');
        return;
      }
      const target = docTargets.find((t) => t.id === anchorTargetId);
      const displayLabel = linkLabel.trim() || target?.label || 'Aller à la section';
      restoreSelection();
      document.execCommand(
        'insertHTML',
        false,
        `<a href="#${escapeHtml(anchorTargetId)}" data-plume-anchor-link="true">${escapeHtml(displayLabel)}</a>&nbsp;`,
      );
      emitChange();
      setShowLinkPopover(false);
      setLinkLabel('');
      onNotify(`Lien interne vers « ${target?.label ?? anchorTargetId} » inséré.`, 'success');
      return;
    }

    // Create a named anchor marker at cursor
    const cleanName = newAnchorName.trim();
    if (!cleanName) return;
    const anchorId = `ancre-${slugifyAnchor(cleanName)}`;
    restoreSelection();
    document.execCommand(
      'insertHTML',
      false,
      `<span id="${escapeHtml(anchorId)}" data-plume-anchor="true" contenteditable="false" title="Ancre interne : ${escapeHtml(cleanName)}" class="inline-flex items-center px-1.5 py-0.5 mx-0.5 text-[11px] font-mono-tabular rounded bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] select-none">#${escapeHtml(cleanName)}</span>&nbsp;`,
    );
    emitChange();
    setShowLinkPopover(false);
    setNewAnchorName('');
    onNotify(`Ancre « #${cleanName} » posée dans le texte.`, 'success');
  };

  const handleEditorClick = (e: React.MouseEvent<HTMLDivElement>) => {
    refreshActiveTableCell();
    const targetEl = e.target as HTMLElement | null;
    const anchorEl = targetEl?.closest('a') as HTMLAnchorElement | null;
    if (!anchorEl) return;
    const href = anchorEl.getAttribute('href') ?? '';
    if (href.startsWith('#') && href.length > 1) {
      e.preventDefault();
      const targetId = href.slice(1);
      const dest = editorRef.current?.querySelector(`[id="${CSS.escape(targetId)}"]`);
      if (dest) {
        dest.scrollIntoView({ behavior: 'smooth', block: 'center' });
        const label = (dest.textContent ?? targetId).replace(/^#/, '').trim();
        onNotify(`Déplacement vers « ${label} ».`, 'info');
      } else {
        onNotify('Ancre introuvable dans ce document.', 'error');
      }
    }
  };

  const handleReplaceAll = () => {
    const q = findQuery.trim();
    if (!q || !editorRef.current) return;
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'gi');
    const walker = document.createTreeWalker(editorRef.current, NodeFilter.SHOW_TEXT);
    const nodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      nodes.push(current as Text);
      current = walker.nextNode();
    }
    let replaced = 0;
    for (const node of nodes) {
      const val = node.nodeValue ?? '';
      const matches = val.match(regex);
      if (matches) {
        replaced += matches.length;
        node.nodeValue = val.replace(regex, replaceValue);
      }
    }
    if (replaced > 0) {
      emitChange();
      onNotify(`${replaced} occurrence${replaced > 1 ? 's' : ''} remplacée${replaced > 1 ? 's' : ''}.`, 'success');
    } else {
      onNotify(`Aucune occurrence de « ${q} » trouvée.`, 'info');
    }
  };

  const locateTerm = (term: string) => {
    setShowFindBar(true);
    setFindQuery(term);
    // Select first occurrence in DOM if possible for immediate visual feedback
    const el = editorRef.current;
    if (!el || !term) return;
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const lowerTerm = term.toLowerCase();
    let node = walker.nextNode();
    while (node) {
      const txt = node.nodeValue ?? '';
      const idx = txt.toLowerCase().indexOf(lowerTerm);
      if (idx !== -1) {
        const range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, idx + term.length);
        const sel = window.getSelection();
        sel?.removeAllRanges();
        sel?.addRange(range);
        (node.parentElement ?? el).scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      node = walker.nextNode();
    }
  };

  const findMatchCount = useMemo(() => {
    const q = findQuery.trim();
    if (!q || !showFindBar) return 0;
    const plain = html.replace(/<[^>]+>/g, ' ');
    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = plain.match(new RegExp(escaped, 'gi'));
    return m ? m.length : 0;
  }, [findQuery, html, showFindBar]);

  // Run style analysis only when Relecture panel is open (keeps typing instant)
  const analysis = useMemo(() => {
    if (sidePanel !== 'relecture') return null;
    return analyzeFrenchStyle(html);
  }, [html, sidePanel]);

  const filteredLore = useMemo(() => {
    if (!loreSheets) return [];
    const q = loreSearch.trim().toLowerCase();
    if (!q) return loreSheets;
    return loreSheets.filter(
      (s) =>
        s.name.toLowerCase().includes(q) ||
        s.role.toLowerCase().includes(q) ||
        s.summary.toLowerCase().includes(q),
    );
  }, [loreSearch, loreSheets]);

  const pageHorizontalPaddingClass =
    layout.margins === 'narrow'
      ? 'px-6 sm:px-10'
      : layout.margins === 'wide'
        ? 'px-8 sm:px-24'
        : 'px-6 sm:px-16';

  const continuousPaddingClass =
    layout.margins === 'narrow'
      ? 'px-6 sm:px-10 py-8'
      : layout.margins === 'wide'
        ? 'px-8 sm:px-24 py-12'
        : 'px-6 sm:px-16 py-10';

  const rulerMarginCm = layout.margins === 'narrow' ? 1.5 : layout.margins === 'wide' ? 3.8 : 2.5;
  const rulerMarginPct = (rulerMarginCm / 21) * 100;

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[var(--sk-bg)]">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          insertImageFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* Responsive Wrapping Formatting Toolbar (never creates scrollbars) */}
      <div
        className={`px-3 py-1.5 border-b border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 transition-opacity ${
          focusMode ? 'opacity-45 hover:opacity-100' : ''
        }`}
      >
        <div className="flex flex-wrap items-center gap-0.5">
          {/* Style selector */}
          <select
            aria-label="Style de paragraphe"
            defaultValue="P"
            onChange={(e) => {
              applyHeading(e.target.value);
              e.target.value = 'P';
            }}
            className="h-8 px-2 mr-1 text-xs font-medium rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
          >
            <option value="P">Normal</option>
            <option value="H1">Titre 1</option>
            <option value="H2">Titre 2</option>
            <option value="H3">Titre 3</option>
          </select>

          {/* Shared Visual Font Picker (every font displayed in its own typeface) */}
          <div className="mr-1">
            <FontPicker
              compact
              value={resolvedFont.id}
              onBeforeOpen={saveSelection}
              onSelect={(font) => applyFontChoice(font, false)}
            />
          </div>

          {/* Font Size selector (applies to selection or document base size) */}
          <select
            aria-label="Taille de la police"
            title="Taille de la police (sélection ou document)"
            value={FONT_SIZE_PRESETS.includes(layout.fontSize) ? layout.fontSize : 16}
            onMouseDown={saveSelection}
            onChange={(e) => applyFontSizeChoice(Number(e.target.value))}
            className="h-8 px-1.5 mr-1 text-xs font-mono-tabular font-medium rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] cursor-pointer"
          >
            {FONT_SIZE_PRESETS.map((sz) => (
              <option key={sz} value={sz}>
                {sz}
              </option>
            ))}
          </select>

          <div className="w-px h-5 bg-[var(--sk-border)] mx-1" />

          <button
            type="button"
            onClick={() => runCmd('bold')}
            title="Gras (Ctrl+B)"
            aria-label="Gras"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('italic')}
            title="Italique (Ctrl+I)"
            aria-label="Italique"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('underline')}
            title="Souligné (Ctrl+U)"
            aria-label="Souligné"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Underline className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('strikeThrough')}
            title="Barré"
            aria-label="Barré"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Strikethrough className="w-3.5 h-3.5" />
          </button>

          {/* Color & Highlight Floating Popover */}
          <div className="relative">
            <button
              ref={colorBtnRef}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={openColorMenu}
              title="Couleur de la police & surlignage"
              aria-label="Couleur de la police et surlignage"
              aria-expanded={showColorMenu}
              className={`relative w-8 h-8 rounded-md flex items-center justify-center cursor-pointer transition-colors ${
                showColorMenu
                  ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Highlighter className="w-3.5 h-3.5 -mt-0.5" />
              <span
                className="absolute bottom-1 left-1.5 right-1.5 h-[3px] rounded-full border border-black/10"
                style={{
                  background: `linear-gradient(90deg, ${lastTextColor} 50%, ${lastHighlightColor} 50%)`,
                }}
              />
            </button>
            {showColorMenu && (
              <>
                <div onClick={() => setShowColorMenu(false)} className="fixed inset-0 z-30" />
                <div
                  style={{ top: popoverPos.top, left: popoverPos.left }}
                  className="fixed w-[272px] max-h-[calc(100vh-20px)] overflow-y-auto p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-2xl z-40 space-y-3 text-xs"
                >
                  {/* Couleur de la police */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-[var(--sk-ink)]">
                        Couleur de la police
                      </p>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          applyTextColor('#15221E');
                          setShowColorMenu(false);
                        }}
                        className="text-[10px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                      >
                        Par défaut
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {TEXT_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            applyTextColor(sw.hex);
                            setShowColorMenu(false);
                          }}
                          title={sw.label}
                          aria-label={`Couleur du texte : ${sw.label}`}
                          style={{ backgroundColor: sw.hex }}
                          className="w-7 h-7 rounded-full border border-black/15 hover:scale-110 transition-transform cursor-pointer"
                        />
                      ))}
                    </div>
                    <label className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-[var(--sk-muted)] cursor-pointer">
                      <span>Couleur personnalisée</span>
                      <input
                        type="color"
                        value={lastTextColor}
                        onChange={(e) => applyTextColor(e.target.value)}
                        className="w-7 h-6 rounded border border-[var(--sk-border)] bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>

                  {/* Surlignage */}
                  <div className="space-y-2 pt-2.5 border-t border-[var(--sk-border)]">
                    <div className="flex items-center justify-between">
                      <p className="text-[11px] font-semibold text-[var(--sk-ink)]">Surlignage</p>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          applyHighlightColor('transparent');
                          setShowColorMenu(false);
                        }}
                        className="text-[10px] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                      >
                        Effacer
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {HIGHLIGHT_SWATCHES.map((sw) => (
                        <button
                          key={sw.hex}
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => {
                            applyHighlightColor(sw.hex);
                            setShowColorMenu(false);
                          }}
                          style={{
                            backgroundColor: sw.hex === 'transparent' ? '#FFFFFF' : sw.hex,
                          }}
                          title={sw.label}
                          aria-label={`Surlignage : ${sw.label}`}
                          className="w-7 h-7 rounded-full border border-black/20 hover:scale-110 transition-transform flex items-center justify-center cursor-pointer text-xs font-semibold text-slate-500"
                        >
                          {sw.hex === 'transparent' ? '×' : ''}
                        </button>
                      ))}
                    </div>
                    <label className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-[var(--sk-muted)] cursor-pointer">
                      <span>Surlignage personnalisé</span>
                      <input
                        type="color"
                        value={lastHighlightColor}
                        onChange={(e) => applyHighlightColor(e.target.value)}
                        className="w-7 h-6 rounded border border-[var(--sk-border)] bg-transparent cursor-pointer"
                      />
                    </label>
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="w-px h-5 bg-[var(--sk-border)] mx-1" />

          {/* Alignment */}
          <button
            type="button"
            onClick={() => runCmd('justifyLeft')}
            title="Aligner à gauche"
            aria-label="Aligner à gauche"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <AlignLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('justifyCenter')}
            title="Centrer"
            aria-label="Centrer"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <AlignCenter className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('justifyRight')}
            title="Aligner à droite"
            aria-label="Aligner à droite"
            className="hidden sm:flex w-8 h-8 rounded-md items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <AlignRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('justifyFull')}
            title="Justifier"
            aria-label="Justifier"
            className="hidden md:flex w-8 h-8 rounded-md items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <AlignJustify className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-5 bg-[var(--sk-border)] mx-1" />

          {/* Lists, Quote, Insertions */}
          <button
            type="button"
            onClick={() => runCmd('insertUnorderedList')}
            title="Liste à puces"
            aria-label="Liste à puces"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('insertOrderedList')}
            title="Liste numérotée"
            aria-label="Liste numérotée"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <ListOrdered className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => applyHeading('BLOCKQUOTE')}
            title="Citation"
            aria-label="Citation"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Quote className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('insertHorizontalRule')}
            title="Séparateur horizontal"
            aria-label="Séparateur horizontal"
            className="hidden lg:flex w-8 h-8 rounded-md items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onMouseDown={saveSelection}
            onClick={insertPageBreak}
            title="Insérer un saut de page"
            aria-label="Insérer un saut de page"
            className="hidden sm:flex w-8 h-8 rounded-md items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Files className="w-3.5 h-3.5" />
          </button>

          {/* Link & Anchor Floating Popover */}
          <div className="relative">
            <button
              ref={linkBtnRef}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={openLinkPopover}
              title="Insérer un lien personnalisé ou une ancre"
              aria-label="Insérer un lien ou une ancre"
              className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer ${
                showLinkPopover
                  ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Link2 className="w-3.5 h-3.5" />
            </button>
            {showLinkPopover && (
              <>
                <div onClick={() => setShowLinkPopover(false)} className="fixed inset-0 z-30" />
                <form
                  onSubmit={handleLinkSubmit}
                  style={{ top: popoverPos.top, left: popoverPos.left }}
                  className="fixed w-80 max-h-[calc(100vh-20px)] overflow-y-auto p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-2xl z-40 space-y-3 text-xs"
                >
                  <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
                    {(
                      [
                        { id: 'web', label: 'Lien Web' },
                        { id: 'anchor', label: 'Vers ancre' },
                        { id: 'create-anchor', label: '+ Ancre' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setLinkMode(tab.id)}
                        className={`py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                          linkMode === tab.id
                            ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] font-semibold shadow-2xs'
                            : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  {linkMode === 'web' && (
                    <div className="space-y-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[var(--sk-muted)]">
                          Intitulé affiché
                        </span>
                        <input
                          type="text"
                          autoFocus
                          value={linkLabel}
                          onChange={(e) => setLinkLabel(e.target.value)}
                          placeholder="Ex. Consulter le décret officiel"
                          className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[var(--sk-muted)]">
                          Adresse (URL)
                        </span>
                        <input
                          type="text"
                          value={linkUrl}
                          onChange={(e) => setLinkUrl(e.target.value)}
                          placeholder="https://…"
                          className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                        />
                      </label>
                    </div>
                  )}

                  {linkMode === 'anchor' && (
                    <div className="space-y-2">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[var(--sk-muted)]">
                          Intitulé du lien
                        </span>
                        <input
                          type="text"
                          autoFocus
                          value={linkLabel}
                          onChange={(e) => setLinkLabel(e.target.value)}
                          placeholder="Ex. Voir la conclusion"
                          className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[var(--sk-muted)]">
                          Destination (titres &amp; ancres du texte)
                        </span>
                        {docTargets.length === 0 ? (
                          <p className="text-[11px] text-[var(--sk-muted)] leading-relaxed p-2 rounded-md border border-dashed border-[var(--sk-border)]">
                            Aucun titre (H1–H3) ni ancre trouvé. Posez une ancre avec « + Ancre » ou
                            formatez un titre.
                          </p>
                        ) : (
                          <select
                            value={anchorTargetId}
                            onChange={(e) => setAnchorTargetId(e.target.value)}
                            className="w-full h-8 px-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                          >
                            {docTargets.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.kind === 'anchor' ? `# ${t.label}` : `Titre · ${t.label}`}
                              </option>
                            ))}
                          </select>
                        )}
                      </label>
                    </div>
                  )}

                  {linkMode === 'create-anchor' && (
                    <div className="space-y-2">
                      <p className="text-[11px] text-[var(--sk-muted)] leading-relaxed">
                        Pose un repère cliquable à l’endroit du curseur pour y renvoyer depuis un
                        autre passage du document.
                      </p>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-[var(--sk-muted)]">
                          Nom de l’ancre
                        </span>
                        <input
                          type="text"
                          autoFocus
                          value={newAnchorName}
                          onChange={(e) => setNewAnchorName(e.target.value)}
                          placeholder="Ex. annexe-1, budget, conclusion"
                          className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                        />
                      </label>
                    </div>
                  )}

                  <button
                    type="submit"
                    className="w-full h-8 rounded-md bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    {linkMode === 'create-anchor' ? (
                      <>
                        <Anchor className="w-3.5 h-3.5" />
                        <span>Poser l’ancre</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Insérer le lien</span>
                      </>
                    )}
                  </button>
                </form>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            title="Insérer une image locale"
            aria-label="Insérer une image locale"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </button>

          {/* Configurable Table Floating Popover */}
          <div className="relative">
            <button
              ref={tableBtnRef}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                saveSelection();
              }}
              onClick={openTablePopover}
              title="Insérer un tableau (choisir lignes & colonnes)"
              aria-label="Insérer un tableau"
              className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer ${
                showTablePopover || inTable
                  ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Table className="w-3.5 h-3.5" />
            </button>
            {showTablePopover && (
              <>
                <div onClick={() => setShowTablePopover(false)} className="fixed inset-0 z-30" />
                <form
                  onSubmit={handleInsertTable}
                  style={{ top: popoverPos.top, left: popoverPos.left }}
                  className="fixed w-64 max-h-[calc(100vh-20px)] overflow-y-auto p-3.5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-2xl z-40 space-y-3 text-xs"
                >
                  <p className="font-semibold text-[var(--sk-ink)]">Nouveau tableau</p>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--sk-muted)]">
                        Colonnes (1–8)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={tableCols}
                        onChange={(e) => setTableCols(Number(e.target.value) || 1)}
                        className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                      />
                    </label>
                    <label className="space-y-1">
                      <span className="text-[11px] font-semibold text-[var(--sk-muted)]">
                        Lignes (1–15)
                      </span>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={tableRows}
                        onChange={(e) => setTableRows(Number(e.target.value) || 1)}
                        className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] font-mono-tabular"
                      />
                    </label>
                  </div>

                  <label className="flex items-center justify-between cursor-pointer">
                    <span className="text-[11px] text-[var(--sk-ink)]">
                      Ligne d’en-tête grisée
                    </span>
                    <input
                      type="checkbox"
                      checked={tableHasHeader}
                      onChange={(e) => setTableHasHeader(e.target.checked)}
                      className="accent-[var(--sk-accent)]"
                    />
                  </label>

                  <button
                    type="submit"
                    className="w-full h-8 rounded-md bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      Insérer ({Math.max(1, Math.min(8, tableCols))} ×{' '}
                      {Math.max(1, Math.min(15, tableRows))})
                    </span>
                  </button>
                </form>
              </>
            )}
          </div>

          <div className="w-px h-5 bg-[var(--sk-border)] mx-1" />

          <button
            type="button"
            onClick={() => runCmd('undo')}
            title="Annuler (Ctrl+Z)"
            aria-label="Annuler"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => runCmd('redo')}
            title="Rétablir (Ctrl+Y)"
            aria-label="Rétablir"
            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Right Utility Controls */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowFindBar((v) => !v)}
            aria-pressed={showFindBar}
            title="Rechercher & Remplacer (Ctrl+F)"
            className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer ${
              showFindBar
                ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>

          {/* Layout & Ruler Floating Popover */}
          <div className="relative">
            <button
              ref={layoutBtnRef}
              type="button"
              onClick={openLayoutMenu}
              title="Mise en page, numérotation, police, marges & règle"
              aria-expanded={showLayoutMenu}
              className={`inline-flex items-center gap-1 px-2 h-8 text-xs font-medium rounded-md cursor-pointer ${
                showLayoutMenu
                  ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Page</span>
            </button>
            {showLayoutMenu && (
              <>
                <div onClick={() => setShowLayoutMenu(false)} className="fixed inset-0 z-30" />
                <div
                  style={{ top: popoverPos.top, left: popoverPos.left }}
                  className="fixed w-[304px] max-h-[calc(100vh-20px)] overflow-y-auto p-4 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-2xl z-40 space-y-3.5 text-xs"
                >
                  <div className="space-y-1.5">
                    <span className="font-semibold text-[var(--sk-muted)] block">
                      Affichage des pages
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'pages', label: 'Pages A4' },
                          { id: 'continuous', label: 'Continu' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeLayout({ paginationMode: m.id })}
                          className={`py-1.5 rounded-md border cursor-pointer ${
                            paginationMode === m.id
                              ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                              : 'border-[var(--sk-border)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2 pt-1 border-t border-[var(--sk-border)]">
                    <span className="font-semibold text-[var(--sk-muted)] flex items-center gap-1.5">
                      <Hash className="w-3.5 h-3.5" />
                      <span>Numérotation des pages</span>
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'none', label: 'Aucune' },
                          { id: 'bottom-center', label: 'Bas centre' },
                          { id: 'bottom-right', label: 'Bas droite' },
                          { id: 'top-right', label: 'Haut droite' },
                        ] as const
                      ).map((pos) => (
                        <button
                          key={pos.id}
                          type="button"
                          onClick={() => onChangeLayout({ pageNumbers: pos.id })}
                          className={`py-1.5 rounded-md border cursor-pointer ${
                            pageNumbers === pos.id
                              ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                              : 'border-[var(--sk-border)]'
                          }`}
                        >
                          {pos.label}
                        </button>
                      ))}
                    </div>

                    {pageNumbers !== 'none' && (
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            { id: 'simple', label: '1' },
                            { id: 'of-total', label: '1 / 3' },
                            { id: 'page-label', label: 'Page 1' },
                          ] as const
                        ).map((fmt) => (
                          <button
                            key={fmt.id}
                            type="button"
                            onClick={() => onChangeLayout({ pageNumberFormat: fmt.id })}
                            className={`py-1 rounded-md border font-mono-tabular text-[11px] cursor-pointer ${
                              pageNumberFormat === fmt.id
                                ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                                : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                            }`}
                          >
                            {fmt.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 pt-1 border-t border-[var(--sk-border)]">
                    <span className="font-semibold text-[var(--sk-muted)] block">
                      Police du document
                    </span>
                    <FontPicker
                      align="right"
                      value={resolvedFont.id}
                      onSelect={(font) => applyFontChoice(font, true)}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="font-semibold text-[var(--sk-muted)] block">Marges</span>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'narrow', label: 'Étroites' },
                          { id: 'normal', label: 'Normales' },
                          { id: 'wide', label: 'Larges' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => onChangeLayout({ margins: m.id })}
                          className={`py-1.5 rounded-md border cursor-pointer ${
                            layout.margins === m.id
                              ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                              : 'border-[var(--sk-border)]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="space-y-1 block">
                    <span className="flex justify-between font-medium">
                      <span>Taille de base</span>
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {layout.fontSize} px
                      </span>
                    </span>
                    <input
                      type="range"
                      min={11}
                      max={28}
                      step={1}
                      value={Math.max(11, Math.min(28, layout.fontSize))}
                      onChange={(e) => onChangeLayout({ fontSize: Number(e.target.value) })}
                      className="w-full accent-[var(--sk-accent)]"
                    />
                  </label>

                  <label className="space-y-1 block">
                    <span className="flex justify-between font-medium">
                      <span>Interligne</span>
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {layout.lineHeight.toFixed(2)}
                      </span>
                    </span>
                    <input
                      type="range"
                      min={1.2}
                      max={2.2}
                      step={0.1}
                      value={layout.lineHeight}
                      onChange={(e) => onChangeLayout({ lineHeight: Number(e.target.value) })}
                      className="w-full accent-[var(--sk-accent)]"
                    />
                  </label>

                  <label className="flex items-center justify-between pt-1 border-t border-[var(--sk-border)] cursor-pointer">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Ruler className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                      <span>Règle graduée (cm)</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={layout.showRuler}
                      onChange={(e) => onChangeLayout({ showRuler: e.target.checked })}
                      className="accent-[var(--sk-accent)]"
                    />
                  </label>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSidePanel((p) => (p === 'relecture' ? null : 'relecture'))}
            aria-pressed={sidePanel === 'relecture'}
            title="Assistant de relecture (répétitions, phrases longues, adverbes)"
            className={`inline-flex items-center gap-1 px-2 h-8 text-xs font-medium rounded-md cursor-pointer ${
              sidePanel === 'relecture'
                ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Relecture</span>
          </button>

          <button
            type="button"
            onClick={() => setSidePanel((p) => (p === 'snapshots' ? null : 'snapshots'))}
            aria-pressed={sidePanel === 'snapshots'}
            title="Instantanés de version"
            className={`inline-flex items-center gap-1 px-2 h-8 text-xs font-medium rounded-md cursor-pointer ${
              sidePanel === 'snapshots'
                ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Versions</span>
            {snapshots.length > 0 && (
              <span className="font-mono-tabular text-[11px]">{snapshots.length}</span>
            )}
          </button>

          {loreSheets && (
            <button
              type="button"
              onClick={() => setSidePanel((p) => (p === 'lore' ? null : 'lore'))}
              aria-pressed={sidePanel === 'lore'}
              title="Consulter les fiches personnages & lieux"
              className={`inline-flex items-center gap-1 px-2 h-8 text-xs font-medium rounded-md cursor-pointer ${
                sidePanel === 'lore'
                  ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                  : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Fiches</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFocusMode}
            aria-pressed={focusMode}
            title={focusMode ? 'Quitter le mode Focus (Échap)' : 'Mode Focus sans distraction'}
            className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer ${
              focusMode
                ? 'bg-[var(--sk-accent)] text-[var(--sk-accent-ink)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            {focusMode ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {/* Contextual Table Operations Bar (visible whenever caret is inside a table) */}
      {inTable && (
        <div className="px-3 py-1.5 border-b border-[var(--sk-border)] bg-[var(--sk-accent-soft)]/45 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="inline-flex items-center gap-1 font-semibold text-[var(--sk-accent)] mr-1">
            <Table className="w-3.5 h-3.5" />
            <span>Tableau</span>
          </span>
          <button
            type="button"
            onClick={() => addTableRow('before')}
            className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] cursor-pointer"
          >
            + Ligne avant
          </button>
          <button
            type="button"
            onClick={() => addTableRow('after')}
            className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] cursor-pointer"
          >
            + Ligne après
          </button>
          <button
            type="button"
            onClick={deleteTableRow}
            className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:text-red-600 cursor-pointer"
          >
            Suppr. ligne
          </button>
          <div className="w-px h-4 bg-[var(--sk-border)] mx-0.5" />
          <button
            type="button"
            onClick={() => addTableCol('before')}
            className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] cursor-pointer"
          >
            + Col. gauche
          </button>
          <button
            type="button"
            onClick={() => addTableCol('after')}
            className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] cursor-pointer"
          >
            + Col. droite
          </button>
          <button
            type="button"
            onClick={deleteTableCol}
            className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:text-red-600 cursor-pointer"
          >
            Suppr. colonne
          </button>
          <button
            type="button"
            onClick={deleteActiveTable}
            className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] text-red-700 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            <span>Supprimer tableau</span>
          </button>
        </div>
      )}

      {/* Find & Replace Inline Bar */}
      {showFindBar && (
        <div className="px-4 py-2 border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/85 flex flex-wrap items-center gap-2 text-xs">
          <Search className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />
          <input
            type="text"
            autoFocus
            value={findQuery}
            onChange={(e) => setFindQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') locateTerm(findQuery);
            }}
            placeholder="Rechercher…"
            className="h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] w-44"
          />
          <input
            type="text"
            value={replaceValue}
            onChange={(e) => setReplaceValue(e.target.value)}
            placeholder="Remplacer par…"
            className="h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] w-44"
          />
          <button
            type="button"
            onClick={() => locateTerm(findQuery)}
            className="px-2.5 h-8 rounded-md border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            Localiser
          </button>
          <button
            type="button"
            onClick={handleReplaceAll}
            className="px-2.5 h-8 rounded-md bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] cursor-pointer"
          >
            Tout remplacer
          </button>
          {findQuery.trim() && (
            <span className="font-mono-tabular text-[var(--sk-muted)]">
              {findMatchCount} résultat{findMatchCount > 1 ? 's' : ''}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowFindBar(false)}
            aria-label="Fermer la recherche"
            className="ml-auto w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Writing Canvas + Optional Contextual Drawer */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-6 md:py-8">
          <div className="max-w-[794px] mx-auto">
            {/* Optional Interactive Horizontal Word-style Ruler (Desktop Only) */}
            {layout.showRuler && !focusMode && (
              <div
                title="Règle de page (0 à 21 cm) — cliquez pour basculer les marges"
                onClick={() => {
                  const next =
                    layout.margins === 'narrow'
                      ? 'normal'
                      : layout.margins === 'normal'
                        ? 'wide'
                        : 'narrow';
                  onChangeLayout({ margins: next });
                }}
                className="hidden sm:flex relative h-6 mb-2 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden select-none cursor-pointer items-end"
              >
                {/* Left shaded margin zone */}
                <div
                  style={{ width: `${rulerMarginPct}%` }}
                  className="absolute left-0 top-0 bottom-0 bg-[var(--sk-surface-muted)] border-r border-[var(--sk-accent)]/60"
                />
                {/* Right shaded margin zone */}
                <div
                  style={{ width: `${rulerMarginPct}%` }}
                  className="absolute right-0 top-0 bottom-0 bg-[var(--sk-surface-muted)] border-l border-[var(--sk-accent)]/60"
                />
                {/* Centimeter graduations 0..21 */}
                <div className="relative z-10 w-full flex justify-between px-1 text-[9px] font-mono-tabular text-[var(--sk-muted)] leading-none pb-1">
                  {Array.from({ length: 22 }, (_, cm) => (
                    <div key={cm} className="flex flex-col items-center">
                      <span>{cm % 2 === 0 ? cm : '·'}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Dynamic non-destructive CSS page-flow pushes */}
            {paginationMode === 'pages' && paginationCss && <style>{paginationCss}</style>}

            {/* Classic A4 Multi-Page Stack OR Continuous Sheet */}
            {paginationMode === 'pages' ? (
              <div
                ref={pageStackRef}
                style={{
                  minHeight: `${pageCount * A4_PAGE_H + (pageCount - 1) * A4_PAGE_GAP}px`,
                }}
                className="relative"
              >
                {/* Layer 1: Individual A4 Paper Sheets with Page Numbers */}
                <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0">
                  {Array.from({ length: pageCount }, (_, idx) => {
                    const num = idx + 1;
                    const pageLabel = formatPageNumberLabel(num, pageCount, pageNumberFormat);
                    return (
                      <div
                        key={num}
                        style={{
                          top: `${idx * A4_STRIDE}px`,
                          height: `${A4_PAGE_H}px`,
                        }}
                        className="absolute left-0 right-0 rounded-sm border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-sm"
                      >
                        {pageNumbers === 'top-right' && (
                          <span
                            className={`absolute top-5 right-0 ${pageHorizontalPaddingClass} text-[11px] font-mono-tabular text-[var(--sk-muted)]`}
                          >
                            {pageLabel}
                          </span>
                        )}
                        {pageNumbers === 'bottom-center' && (
                          <span className="absolute bottom-5 inset-x-0 text-center text-[11px] font-mono-tabular text-[var(--sk-muted)]">
                            {pageLabel}
                          </span>
                        )}
                        {pageNumbers === 'bottom-right' && (
                          <span
                            className={`absolute bottom-5 right-0 ${pageHorizontalPaddingClass} text-[11px] font-mono-tabular text-[var(--sk-muted)]`}
                          >
                            {pageLabel}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Layer 2: Continuous Editable Content flowing cleanly across A4 sheets */}
                <article
                  style={{
                    paddingTop: `${A4_MARGIN_TOP}px`,
                    paddingBottom: `${A4_MARGIN_BOTTOM}px`,
                  }}
                  className={`relative z-10 ${pageHorizontalPaddingClass}`}
                >
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => onChangeTitle(e.target.value)}
                    placeholder="Titre du document…"
                    aria-label="Titre"
                    style={{ fontFamily: resolvedFont.cssFamily }}
                    className="w-full bg-transparent text-2xl sm:text-3xl font-bold tracking-tight text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/50 focus:outline-none pb-2"
                  />

                  {subtitleSlot && <div className="mb-4">{subtitleSlot}</div>}

                  <div className="h-px bg-[var(--sk-border)] mb-6" />

                  <div
                    id="plume-paginated-editor"
                    ref={editorRef}
                    contentEditable
                    suppressContentEditableWarning
                    spellCheck
                    lang="fr"
                    aria-label="Zone de rédaction"
                    onFocus={() => {
                      try {
                        document.execCommand('defaultParagraphSeparator', false, 'p');
                      } catch {
                        // ignore unsupported browsers
                      }
                    }}
                    onInput={() => {
                      emitChange();
                      schedulePagination();
                    }}
                    onKeyUp={refreshActiveTableCell}
                    onMouseUp={refreshActiveTableCell}
                    onClick={handleEditorClick}
                    style={{
                      fontFamily: resolvedFont.cssFamily,
                      fontSize: `${layout.fontSize}px`,
                      lineHeight: layout.lineHeight,
                    }}
                    className="min-h-[820px] focus:outline-none text-[var(--sk-ink)]
                      [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:leading-snug
                      [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2.5 [&_h2]:leading-snug
                      [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2
                      [&_p]:mb-3.5
                      [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3.5
                      [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3.5
                      [&_li]:mb-1
                      [&_blockquote]:border-l-3 [&_blockquote]:border-[var(--sk-accent)] [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-[var(--sk-muted)] [&_blockquote]:my-4
                      [&_hr]:border-[var(--sk-border-strong)] [&_hr]:my-6
                      [&_a]:text-[var(--sk-accent)] [&_a]:underline
                      [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_table]:text-sm
                      [&_th]:border [&_th]:border-[var(--sk-border-strong)] [&_th]:bg-[var(--sk-surface-muted)] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold
                      [&_td]:border [&_td]:border-[var(--sk-border)] [&_td]:px-2.5 [&_td]:py-1.5"
                  />
                </article>
              </div>
            ) : (
              <article
                className={`min-h-[72vh] rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xs ${continuousPaddingClass}`}
              >
                <input
                  type="text"
                  value={title}
                  onChange={(e) => onChangeTitle(e.target.value)}
                  placeholder="Titre du document…"
                  aria-label="Titre"
                  style={{ fontFamily: resolvedFont.cssFamily }}
                  className="w-full bg-transparent text-2xl sm:text-3xl font-bold tracking-tight text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)]/50 focus:outline-none pb-2"
                />

                {subtitleSlot && <div className="mb-4">{subtitleSlot}</div>}

                <div className="h-px bg-[var(--sk-border)] mb-6" />

                <div
                  ref={editorRef}
                  contentEditable
                  suppressContentEditableWarning
                  spellCheck
                  lang="fr"
                  aria-label="Zone de rédaction"
                  onInput={emitChange}
                  onKeyUp={refreshActiveTableCell}
                  onMouseUp={refreshActiveTableCell}
                  onClick={handleEditorClick}
                  style={{
                    fontFamily: resolvedFont.cssFamily,
                    fontSize: `${layout.fontSize}px`,
                    lineHeight: layout.lineHeight,
                  }}
                  className="min-h-[55vh] focus:outline-none text-[var(--sk-ink)]
                    [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:mt-6 [&_h1]:mb-3 [&_h1]:leading-snug
                    [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:mt-5 [&_h2]:mb-2.5 [&_h2]:leading-snug
                    [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:mt-4 [&_h3]:mb-2
                    [&_p]:mb-3.5
                    [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3.5
                    [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3.5
                    [&_li]:mb-1
                    [&_blockquote]:border-l-3 [&_blockquote]:border-[var(--sk-accent)] [&_blockquote]:pl-4 [&_blockquote]:italic [&_blockquote]:text-[var(--sk-muted)] [&_blockquote]:my-4
                    [&_hr]:border-[var(--sk-border-strong)] [&_hr]:my-6
                    [&_a]:text-[var(--sk-accent)] [&_a]:underline
                    [&_table]:w-full [&_table]:border-collapse [&_table]:my-4 [&_table]:text-sm
                    [&_th]:border [&_th]:border-[var(--sk-border-strong)] [&_th]:bg-[var(--sk-surface-muted)] [&_th]:px-2.5 [&_th]:py-1.5 [&_th]:text-left [&_th]:font-semibold
                    [&_td]:border [&_td]:border-[var(--sk-border)] [&_td]:px-2.5 [&_td]:py-1.5"
                />
              </article>
            )}
          </div>
        </div>

        {/* Right Contextual Drawer: Relecture | Instantanés | Fiches Univers */}
        {sidePanel && (
          <aside className="w-80 max-w-[85vw] shrink-0 border-l border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-col overflow-hidden">
            <div className="px-4 h-12 border-b border-[var(--sk-border)] flex items-center justify-between shrink-0">
              <span className="text-xs font-semibold flex items-center gap-1.5">
                {sidePanel === 'relecture' && (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                    <span>Assistant de relecture</span>
                  </>
                )}
                {sidePanel === 'snapshots' && (
                  <>
                    <History className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                    <span>Instantanés de version</span>
                  </>
                )}
                {sidePanel === 'lore' && (
                  <>
                    <BookOpen className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                    <span>Fiches de l’univers</span>
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={() => setSidePanel(null)}
                aria-label="Fermer le panneau"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5 text-xs">
              {/* RELECTURE PANEL */}
              {sidePanel === 'relecture' && analysis && (
                <>
                  <p className="text-[11px] text-[var(--sk-muted)] leading-relaxed">
                    L’orthographe est soulignée en rouge directement par le correcteur natif de
                    votre appareil. Ici, Plume repère le rythme et les tics de langage hors-ligne.
                  </p>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60">
                      <p className="font-mono-tabular text-sm font-semibold">{analysis.words}</p>
                      <p className="text-[11px] text-[var(--sk-muted)]">Mots</p>
                    </div>
                    <div className="p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60">
                      <p className="font-mono-tabular text-sm font-semibold">
                        {analysis.paragraphs}
                      </p>
                      <p className="text-[11px] text-[var(--sk-muted)]">Paragraphes</p>
                    </div>
                    <div className="p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/60">
                      <p className="font-mono-tabular text-sm font-semibold">
                        {analysis.readingMinutes} min
                      </p>
                      <p className="text-[11px] text-[var(--sk-muted)]">Lecture</p>
                    </div>
                  </div>

                  {/* Nearby Repetitions */}
                  <div className="space-y-2">
                    <h3 className="font-semibold flex items-center justify-between">
                      <span>Répétitions proches</span>
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {analysis.repetitions.length}
                      </span>
                    </h3>
                    {analysis.repetitions.length === 0 ? (
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Aucune répétition rapprochée repérée.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {analysis.repetitions.map((rep) => (
                          <button
                            key={rep.word}
                            type="button"
                            onClick={() => locateTerm(rep.word)}
                            className="w-full text-left p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:border-[var(--sk-accent)] cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold text-[var(--sk-accent)]">
                                {rep.word}
                              </span>
                              <span className="font-mono-tabular text-[11px] text-[var(--sk-muted)]">
                                ×{rep.count}
                              </span>
                            </div>
                            <p className="text-[11px] text-[var(--sk-muted)] line-clamp-2">
                              {rep.snippet}
                            </p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Long Sentences */}
                  <div className="space-y-2">
                    <h3 className="font-semibold flex items-center justify-between">
                      <span>Phrases longues (&gt; 35 mots)</span>
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {analysis.longSentences.length}
                      </span>
                    </h3>
                    {analysis.longSentences.length === 0 ? (
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Bon rythme : aucune phrase trop longue.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {analysis.longSentences.map((s, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => locateTerm(s.snippet.slice(0, 24))}
                            className="w-full text-left p-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:border-[var(--sk-accent)] cursor-pointer space-y-1"
                          >
                            <span className="font-mono-tabular font-semibold text-amber-700 dark:text-amber-400">
                              {s.wordCount} mots
                            </span>
                            <p className="text-[11px] text-[var(--sk-muted)]">{s.snippet}</p>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Adverbs in -ment */}
                  <div className="space-y-2">
                    <h3 className="font-semibold flex items-center justify-between">
                      <span>Adverbes en -ment</span>
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {analysis.adverbs.length}
                      </span>
                    </h3>
                    {analysis.adverbs.length === 0 ? (
                      <p className="text-[11px] text-[var(--sk-muted)]">Aucun adverbe repéré.</p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {analysis.adverbs.map((adv) => (
                          <button
                            key={adv.word}
                            type="button"
                            onClick={() => locateTerm(adv.word)}
                            className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] cursor-pointer font-mono-tabular"
                          >
                            {adv.word} ({adv.count})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Filler Words */}
                  <div className="space-y-2">
                    <h3 className="font-semibold flex items-center justify-between">
                      <span>Mots béquilles</span>
                      <span className="font-mono-tabular text-[var(--sk-muted)]">
                        {analysis.fillers.length}
                      </span>
                    </h3>
                    {analysis.fillers.length === 0 ? (
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Aucun mot béquille repéré.
                      </p>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {analysis.fillers.map((f) => (
                          <button
                            key={f.word}
                            type="button"
                            onClick={() => locateTerm(f.word)}
                            className="px-2 py-1 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)] cursor-pointer font-mono-tabular"
                          >
                            {f.word} ({f.count})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* SNAPSHOTS PANEL */}
              {sidePanel === 'snapshots' && (
                <>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      onCreateSnapshot(
                        snapDraft.trim() || `Version du ${formatTimeShort(Date.now())}`,
                      );
                      setSnapDraft('');
                    }}
                    className="space-y-2 p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50"
                  >
                    <label className="font-semibold block">Figer l’état actuel</label>
                    <input
                      type="text"
                      value={snapDraft}
                      onChange={(e) => setSnapDraft(e.target.value)}
                      placeholder="Ex. Avant réécriture fin…"
                      className="w-full h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                    />
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 h-8 rounded-md bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Créer un instantané</span>
                    </button>
                  </form>

                  {snapshots.length === 0 ? (
                    <p className="text-[11px] text-[var(--sk-muted)] leading-relaxed">
                      Aucun instantané pour ce texte. Créez-en un avant une grosse réécriture pour
                      pouvoir revenir en arrière en 1 clic.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {snapshots.map((snap) => (
                        <div
                          key={snap.id}
                          className="p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-semibold truncate">{snap.label}</p>
                              <p className="text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                                {formatTimeShort(snap.createdAt)} · {snap.wordCount} mots
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onDeleteSnapshot(snap.id)}
                              aria-label="Supprimer cet instantané"
                              className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <button
                            type="button"
                            onClick={() => onRestoreSnapshot(snap)}
                            className="w-full inline-flex items-center justify-center gap-1.5 h-7 rounded-md border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-accent)] text-[11px] font-medium cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>Restaurer cette version</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}

              {/* LORE SHEETS QUICK REFERENCE PANEL (NOVEL MODE) */}
              {sidePanel === 'lore' && loreSheets && (
                <>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="search"
                      value={loreSearch}
                      onChange={(e) => setLoreSearch(e.target.value)}
                      placeholder="Filtrer les fiches…"
                      className="flex-1 h-8 px-2.5 rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                    />
                    {onQuickAddLore && (
                      <button
                        type="button"
                        onClick={onQuickAddLore}
                        className="px-2.5 h-8 rounded-md bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] font-medium cursor-pointer shrink-0"
                      >
                        + Fiche
                      </button>
                    )}
                  </div>

                  {filteredLore.length === 0 ? (
                    <p className="text-[11px] text-[var(--sk-muted)]">
                      Aucune fiche correspondante. Créez des personnages, lieux ou notes dans
                      l’onglet « Fiches & univers ».
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {filteredLore.map((sheet) => {
                        const fieldDefs = LORE_FIELDS_BY_CATEGORY[sheet.category] ?? [];
                        const filledFields = fieldDefs.filter(
                          (f) => (sheet.fields?.[f.key] ?? '').trim().length > 0,
                        );
                        return (
                          <div
                            key={sheet.id}
                            className="p-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-bg)]/50 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-semibold truncate">{sheet.name}</p>
                              <span className="text-[10px] text-[var(--sk-muted)] shrink-0">
                                {LORE_CATEGORY_LABELS[sheet.category]}
                              </span>
                            </div>
                            {sheet.role && (
                              <p className="text-[11px] text-[var(--sk-accent)] font-medium">
                                {sheet.role}
                              </p>
                            )}
                            {sheet.summary && (
                              <p className="text-[11px] text-[var(--sk-muted)] leading-relaxed">
                                {sheet.summary}
                              </p>
                            )}
                            {filledFields.length > 0 && (
                              <div className="pt-1 space-y-1 border-t border-[var(--sk-border)]/70">
                                {filledFields.map((f) => (
                                  <p key={f.key} className="text-[11px] text-[var(--sk-ink)]/85">
                                    <strong className="text-[var(--sk-muted)] font-medium">
                                      {f.label} :
                                    </strong>{' '}
                                    {sheet.fields?.[f.key]}
                                  </p>
                                ))}
                              </div>
                            )}
                            {sheet.traits && (
                              <p className="text-[11px] text-[var(--sk-ink)]/80 pt-0.5">
                                <strong>Repères :</strong> {sheet.traits}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
