import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  BookOpenText,
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Contrast,
  Download,
  EyeOff,
  FileDown,
  Hash,
  Highlighter,
  ImageDown,
  Layers,
  MessageSquarePlus,
  Minimize2,
  MousePointer2,
  PanelLeft,
  Pencil,
  PenTool,
  Redo2,
  RotateCw,
  ScanLine,
  Scissors,
  Search,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Stamp,
  Trash2,
  Type,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { triggerBlobDownload } from '../../core/backup';
import { sendToAppInbox } from '../../core/bus';
import {
  buildReadingSheetMarkdown,
  exportAnnotatedPdfBlob,
  exportPageAsPngBlob,
  renderPageThumbnailDataUrl,
  renderPdfPageToCanvas,
  searchPdfText,
  type LoadedPdf,
} from './pdfEngine';
import type { PdfToolkitTab } from './PdfToolkitModal';
import type {
  AnnotationTool,
  MargeAnnotation,
  MargeDocument,
  MargeSignatureSlot,
  PdfSearchHit,
  StampVariant,
} from './types';

interface ReaderViewProps {
  doc: MargeDocument;
  pdf: LoadedPdf;
  originalBlob: Blob;
  annotations: MargeAnnotation[];
  signatures: MargeSignatureSlot[];
  onBackToLibrary: () => void;
  onChangePage: (page: number) => void;
  onChangeAnnotations: (next: MargeAnnotation[]) => void;
  onChangeReadingNote: (note: string) => void;
  onOpenOrganizer: () => void;
  onOpenToolkit: (tab: PdfToolkitTab) => void;
  onOpenSignatureModal: () => void;
  onNotify: (text: string, tone?: 'info' | 'success' | 'error') => void;
  onJumpToKarneto: () => void;
  initialPanel?: 'carnet' | null;
}

const HIGHLIGHT_COLORS = [
  { id: 'yellow', label: 'Jaune', hex: '#FACC15' },
  { id: 'mint', label: 'Menthe', hex: '#4ADE80' },
  { id: 'sky', label: 'Ciel', hex: '#60A5FA' },
  { id: 'coral', label: 'Corail', hex: '#F87171' },
];

interface PageStageProps {
  pdf: LoadedPdf;
  pageNumber: number;
  scale: number;
  extraRotation: number;
  invertReading: boolean;
  focusRuler: boolean;
  activeTool: AnnotationTool;
  highlightColor: string;
  annotations: MargeAnnotation[];
  selectedAnnId: string | null;
  onSelectAnn: (id: string | null) => void;
  onAddAnnotation: (ann: MargeAnnotation) => void;
  onUpdateAnnotation: (id: string, patch: Partial<MargeAnnotation>) => void;
  onDeleteAnnotation: (id: string) => void;
  onRequestTextAt: (page: number, x: number, y: number, kind: 'text' | 'note') => void;
}

function PdfPageStage({
  pdf,
  pageNumber,
  scale,
  extraRotation,
  invertReading,
  focusRuler,
  activeTool,
  highlightColor,
  annotations,
  selectedAnnId,
  onSelectAnn,
  onAddAnnotation,
  onUpdateAnnotation,
  onDeleteAnnotation,
  onRequestTextAt,
}: PageStageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pageSize, setPageSize] = useState<{ w: number; h: number }>({ w: 620, h: 860 });
  const [rulerY, setRulerY] = useState<number>(0.36);

  // Interactive drawing draft state
  const [rectDraft, setRectDraft] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const [drawDraft, setDrawDraft] = useState<Array<{ x: number; y: number }> | null>(null);
  const dragOriginRef = useRef<{ x: number; y: number } | null>(null);
  const movingAnnRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let active = true;
    let cancelFn: (() => void) | null = null;

    void renderPdfPageToCanvas(pdf, pageNumber, canvas, scale, extraRotation)
      .then((res) => {
        cancelFn = res.cancel;
        if (active) {
          setPageSize({ w: res.width, h: res.height });
        }
      })
      .catch(() => {
        // Render was cancelled due to rapid zoom/page change
      });

    return () => {
      active = false;
      cancelFn?.();
    };
  }, [pdf, pageNumber, scale, extraRotation]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(1, Math.max(0, (e.clientX - rect.left) / Math.max(rect.width, 1)));
    const y = Math.min(1, Math.max(0, (e.clientY - rect.top) / Math.max(rect.height, 1)));
    return { x, y };
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getNormalizedPoint(e);

    if (activeTool === 'select') {
      onSelectAnn(null);
      return;
    }
    if (activeTool === 'text' || activeTool === 'note') {
      onRequestTextAt(pageNumber, pt.x, pt.y, activeTool);
      return;
    }
    if (activeTool === 'highlight' || activeTool === 'redact') {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragOriginRef.current = pt;
      setRectDraft({ x: pt.x, y: pt.y, w: 0, h: 0 });
      return;
    }
    if (activeTool === 'draw') {
      e.currentTarget.setPointerCapture(e.pointerId);
      setDrawDraft([pt]);
    }
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const pt = getNormalizedPoint(e);
    if (focusRuler) {
      setRulerY(pt.y);
    }

    if (movingAnnRef.current) {
      const m = movingAnnRef.current;
      const dx = pt.x - m.startX;
      const dy = pt.y - m.startY;
      onUpdateAnnotation(m.id, {
        x: Math.min(0.95, Math.max(0, m.origX + dx)),
        y: Math.min(0.95, Math.max(0, m.origY + dy)),
      } as Partial<MargeAnnotation>);
      return;
    }

    if (dragOriginRef.current && (activeTool === 'highlight' || activeTool === 'redact')) {
      const origin = dragOriginRef.current;
      setRectDraft({
        x: Math.min(origin.x, pt.x),
        y: Math.min(origin.y, pt.y),
        w: Math.abs(pt.x - origin.x),
        h: Math.abs(pt.y - origin.y),
      });
      return;
    }

    if (drawDraft && activeTool === 'draw') {
      setDrawDraft((prev) => (prev ? [...prev, pt] : [pt]));
    }
  };

  const handleStagePointerUp = () => {
    if (movingAnnRef.current) {
      movingAnnRef.current = null;
      return;
    }

    if (rectDraft && dragOriginRef.current) {
      if (rectDraft.w > 0.012 && rectDraft.h > 0.008) {
        if (activeTool === 'highlight') {
          onAddAnnotation({
            id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            page: pageNumber,
            type: 'highlight',
            x: rectDraft.x,
            y: rectDraft.y,
            w: rectDraft.w,
            h: rectDraft.h,
            color: highlightColor,
            createdAt: Date.now(),
          });
        } else if (activeTool === 'redact') {
          onAddAnnotation({
            id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            page: pageNumber,
            type: 'redact',
            x: rectDraft.x,
            y: rectDraft.y,
            w: rectDraft.w,
            h: rectDraft.h,
            createdAt: Date.now(),
          });
        }
      }
      dragOriginRef.current = null;
      setRectDraft(null);
      return;
    }

    if (drawDraft && drawDraft.length > 2) {
      onAddAnnotation({
        id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        page: pageNumber,
        type: 'draw',
        points: drawDraft,
        color: '#176B5E',
        strokeWidth: 2.6,
        createdAt: Date.now(),
      });
      setDrawDraft(null);
    } else {
      setDrawDraft(null);
    }
  };

  const startMoveAnnotation = (
    e: React.PointerEvent,
    ann: Extract<MargeAnnotation, { x: number; y: number }>,
  ) => {
    e.stopPropagation();
    onSelectAnn(ann.id);
    if (activeTool !== 'select') return;
    const stage = e.currentTarget.closest('[data-pdf-stage="true"]');
    if (!stage) return;
    const rect = stage.getBoundingClientRect();
    const startX = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const startY = (e.clientY - rect.top) / Math.max(rect.height, 1);
    movingAnnRef.current = {
      id: ann.id,
      startX,
      startY,
      origX: ann.x,
      origY: ann.y,
    };
  };

  const pageAnns = annotations.filter((a) => a.page === pageNumber);
  const cursorClass =
    activeTool === 'select'
      ? 'cursor-default'
      : activeTool === 'text' || activeTool === 'note'
        ? 'cursor-text'
        : 'cursor-crosshair';

  return (
    <div
      data-pdf-stage="true"
      onPointerDown={handleStagePointerDown}
      onPointerMove={handleStagePointerMove}
      onPointerUp={handleStagePointerUp}
      onPointerCancel={handleStagePointerUp}
      style={{ width: `${pageSize.w}px`, height: `${pageSize.h}px` }}
      className={`relative shrink-0 bg-white shadow-sm border border-[var(--sk-border-strong)] select-none touch-none ${cursorClass}`}
    >
      <canvas
        ref={canvasRef}
        className={`block ${invertReading ? 'invert-[0.9] hue-rotate-180' : ''}`}
      />

      {/* Freehand Vector SVG Layer */}
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="absolute inset-0 w-full h-full pointer-events-none"
      >
        {pageAnns
          .filter((a): a is Extract<MargeAnnotation, { type: 'draw' }> => a.type === 'draw')
          .map((ann) => (
            <polyline
              key={ann.id}
              fill="none"
              stroke={ann.color}
              strokeWidth={ann.strokeWidth * 0.14}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={ann.points.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
            />
          ))}
        {drawDraft && drawDraft.length > 1 && (
          <polyline
            fill="none"
            stroke="#176B5E"
            strokeWidth="0.38"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={drawDraft.map((p) => `${p.x * 100},${p.y * 100}`).join(' ')}
          />
        )}
      </svg>

      {/* Positioned Annotations Layer */}
      {pageAnns.map((ann) => {
        const isSelected = ann.id === selectedAnnId;

        if (ann.type === 'highlight') {
          return (
            <div
              key={ann.id}
              onPointerDown={(e) => startMoveAnnotation(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${ann.w * 100}%`,
                height: `${ann.h * 100}%`,
                backgroundColor: ann.color,
              }}
              className={`absolute opacity-35 rounded-[2px] ${
                isSelected ? 'ring-2 ring-[var(--sk-accent)] opacity-50' : ''
              } ${activeTool === 'select' ? 'cursor-move' : 'pointer-events-none'}`}
            />
          );
        }

        if (ann.type === 'redact') {
          return (
            <div
              key={ann.id}
              onPointerDown={(e) => startMoveAnnotation(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${ann.w * 100}%`,
                height: `${ann.h * 100}%`,
              }}
              title="Zone caviardée (masquage définitif à l’export PDF)"
              className={`absolute bg-[#0D0E0E] ${
                isSelected ? 'ring-2 ring-[var(--sk-accent)]' : ''
              } ${activeTool === 'select' ? 'cursor-move' : 'pointer-events-none'}`}
            />
          );
        }

        if (ann.type === 'text') {
          return (
            <div
              key={ann.id}
              onPointerDown={(e) => startMoveAnnotation(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                color: ann.color,
                fontSize: `${Math.max(11, Math.round(ann.fontSize * pageSize.h))}px`,
              }}
              className={`absolute font-medium leading-tight whitespace-pre-wrap px-1 rounded ${
                isSelected ? 'ring-2 ring-[var(--sk-accent)] bg-white/80' : ''
              } ${activeTool === 'select' ? 'cursor-move' : 'pointer-events-none'}`}
            >
              {ann.text}
            </div>
          );
        }

        if (ann.type === 'note') {
          return (
            <button
              key={ann.id}
              type="button"
              onPointerDown={(e) => startMoveAnnotation(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                backgroundColor: ann.color,
              }}
              title={ann.text}
              aria-label={`Note : ${ann.text}`}
              className={`absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-white flex items-center justify-center shadow-sm cursor-pointer ${
                isSelected ? 'ring-2 ring-offset-1 ring-[var(--sk-accent)]' : ''
              }`}
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
            </button>
          );
        }

        if (ann.type === 'stamp') {
          return (
            <div
              key={ann.id}
              onPointerDown={(e) => startMoveAnnotation(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${ann.w * 100}%`,
                height: `${ann.h * 100}%`,
                color: ann.color,
                borderColor: ann.color,
              }}
              className={`absolute flex items-center justify-center font-bold uppercase tracking-wide ${
                ann.variant === 'check' ? '' : 'border-2 rounded-xs bg-white/75'
              } ${isSelected ? 'ring-2 ring-[var(--sk-accent)]' : ''} ${
                activeTool === 'select' ? 'cursor-move' : 'pointer-events-none'
              }`}
            >
              {ann.variant === 'check' ? (
                <Check className="w-full h-full stroke-[2.8]" />
              ) : (
                <span style={{ fontSize: `${Math.max(9, Math.round(ann.h * pageSize.h * 0.45))}px` }}>
                  {ann.label}
                </span>
              )}
            </div>
          );
        }

        if (ann.type === 'signature') {
          return (
            <div
              key={ann.id}
              onPointerDown={(e) => startMoveAnnotation(e, ann)}
              style={{
                left: `${ann.x * 100}%`,
                top: `${ann.y * 100}%`,
                width: `${ann.w * 100}%`,
                height: `${ann.h * 100}%`,
              }}
              className={`absolute ${
                isSelected ? 'ring-2 ring-[var(--sk-accent)] bg-white/40' : ''
              } ${activeTool === 'select' ? 'cursor-move' : 'pointer-events-none'}`}
            >
              <img
                src={ann.dataUrl}
                alt={ann.label}
                draggable={false}
                className="w-full h-full object-contain pointer-events-none"
              />
            </div>
          );
        }

        return null;
      })}

      {/* Active Rectangle Draft Preview */}
      {rectDraft && (
        <div
          style={{
            left: `${rectDraft.x * 100}%`,
            top: `${rectDraft.y * 100}%`,
            width: `${rectDraft.w * 100}%`,
            height: `${rectDraft.h * 100}%`,
            backgroundColor: activeTool === 'redact' ? '#0D0E0E' : highlightColor,
          }}
          className={`absolute pointer-events-none ${
            activeTool === 'redact' ? 'opacity-90' : 'opacity-40'
          }`}
        />
      )}

      {/* Selected Annotation Quick Delete Button */}
      {selectedAnnId &&
        (() => {
          const sel = pageAnns.find((a) => a.id === selectedAnnId);
          if (!sel || !('x' in sel)) return null;
          return (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onDeleteAnnotation(sel.id)}
              title="Supprimer cette annotation"
              aria-label="Supprimer cette annotation"
              style={{
                left: `${Math.min(94, sel.x * 100)}%`,
                top: `${Math.max(1, sel.y * 100 - 4)}%`,
              }}
              className="absolute z-20 -translate-y-full px-2 py-1 rounded-md bg-[#15221E] text-white text-[11px] flex items-center gap-1 shadow-md cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              <span>Retirer</span>
            </button>
          );
        })()}

      {/* Focus Reading Ruler Overlay */}
      {focusRuler && (
        <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
          <div
            style={{ height: `${Math.max(0, (rulerY - 0.065) * 100)}%` }}
            className="w-full bg-black/28 transition-[height] duration-75"
          />
          <div className="w-full h-[13%] border-y border-[var(--sk-accent)]/70 bg-transparent" />
          <div className="w-full flex-1 h-full bg-black/28" />
        </div>
      )}
    </div>
  );
}

export function ReaderView({
  doc,
  pdf,
  originalBlob,
  annotations,
  signatures,
  onBackToLibrary,
  onChangePage,
  onChangeAnnotations,
  onChangeReadingNote,
  onOpenOrganizer,
  onOpenToolkit,
  onOpenSignatureModal,
  onNotify,
  onJumpToKarneto,
  initialPanel = null,
}: ReaderViewProps) {
  const [page, setPage] = useState<number>(Math.min(Math.max(1, doc.lastPage), pdf.numPages));
  const [scale, setScale] = useState<number>(1.05);
  const [doublePage, setDoublePage] = useState<boolean>(false);
  const [extraRotation, setExtraRotation] = useState<number>(0);
  const [invertReading, setInvertReading] = useState<boolean>(false);
  const [focusRuler, setFocusRuler] = useState<boolean>(false);

  const [showThumbs, setShowThumbs] = useState<boolean>(false);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [showCarnet, setShowCarnet] = useState<boolean>(initialPanel === 'carnet');
  const [showSearch, setShowSearch] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchHits, setSearchHits] = useState<PdfSearchHit[]>([]);
  const [searching, setSearching] = useState<boolean>(false);

  const [activeTool, setActiveTool] = useState<AnnotationTool>('select');
  const [highlightColor, setHighlightColor] = useState<string>(HIGHLIGHT_COLORS[0].hex);
  const [selectedAnnId, setSelectedAnnId] = useState<string | null>(null);
  const [showExpressMenu, setShowExpressMenu] = useState<boolean>(false);
  const [showToolkitMenu, setShowToolkitMenu] = useState<boolean>(false);
  const [showExportMenu, setShowExportMenu] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  // Inline text/note entry modal
  const [pendingEntry, setPendingEntry] = useState<{
    page: number;
    x: number;
    y: number;
    kind: 'text' | 'note';
    value: string;
  } | null>(null);

  // Undo/Redo history stacks
  const [undoStack, setUndoStack] = useState<MargeAnnotation[][]>([]);
  const [redoStack, setRedoStack] = useState<MargeAnnotation[][]>([]);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Sync page changes back to parent for persistence + Launcher Resume strip
  const goToPage = useCallback(
    (nextPage: number) => {
      const clamped = Math.min(Math.max(1, nextPage), pdf.numPages);
      setPage(clamped);
      setSelectedAnnId(null);
      onChangePage(clamped);
    },
    [onChangePage, pdf.numPages],
  );

  // Generate sidebar thumbnails lazily only when toggled open
  useEffect(() => {
    if (!showThumbs) return;
    let cancelled = false;
    void (async () => {
      for (let p = 1; p <= pdf.numPages; p += 1) {
        if (cancelled) return;
        if (thumbs[p]) continue;
        const url = await renderPageThumbnailDataUrl(pdf, p, 140);
        if (!cancelled) {
          setThumbs((prev) => ({ ...prev, [p]: url }));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showThumbs, pdf, thumbs]);

  // Keyboard shortcuts: Ctrl+F search, Ctrl+Z undo, Ctrl+Y redo, Delete selected annotation, Escape close popovers
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowSearch(true);
        window.setTimeout(() => searchInputRef.current?.focus(), 20);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        if (undoStack.length > 0 && !pendingEntry) {
          e.preventDefault();
          const previous = undoStack[undoStack.length - 1];
          setUndoStack((s) => s.slice(0, -1));
          setRedoStack((s) => [...s, annotations]);
          onChangeAnnotations(previous);
        }
      } else if (
        ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'z')
      ) {
        if (redoStack.length > 0 && !pendingEntry) {
          e.preventDefault();
          const next = redoStack[redoStack.length - 1];
          setRedoStack((s) => s.slice(0, -1));
          setUndoStack((s) => [...s, annotations]);
          onChangeAnnotations(next);
        }
      } else if (e.key === 'Escape') {
        setShowExpressMenu(false);
        setShowToolkitMenu(false);
        setShowExportMenu(false);
        setPendingEntry(null);
        setSelectedAnnId(null);
      } else if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedAnnId &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)
      ) {
        e.preventDefault();
        setUndoStack((s) => [...s.slice(-25), annotations]);
        setRedoStack([]);
        onChangeAnnotations(annotations.filter((a) => a.id !== selectedAnnId));
        setSelectedAnnId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [annotations, onChangeAnnotations, pendingEntry, redoStack, selectedAnnId, undoStack]);

  const commitAnnotations = useCallback(
    (next: MargeAnnotation[]) => {
      setUndoStack((s) => [...s.slice(-25), annotations]);
      setRedoStack([]);
      onChangeAnnotations(next);
    },
    [annotations, onChangeAnnotations],
  );

  const handleAddAnnotation = (ann: MargeAnnotation) => {
    commitAnnotations([...annotations, ann]);
    setSelectedAnnId(ann.id);
    if (ann.type === 'redact') {
      onNotify('Zone caviardée posée — sera masquée définitivement dans le PDF exporté.', 'info');
    }
  };

  const handleUpdateAnnotation = (id: string, patch: Partial<MargeAnnotation>) => {
    onChangeAnnotations(
      annotations.map((a) => (a.id === id ? ({ ...a, ...patch } as MargeAnnotation) : a)),
    );
  };

  const handleDeleteAnnotation = (id: string) => {
    commitAnnotations(annotations.filter((a) => a.id !== id));
    if (selectedAnnId === id) setSelectedAnnId(null);
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((s) => [...s, annotations]);
    onChangeAnnotations(prev);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((s) => s.slice(0, -1));
    setUndoStack((s) => [...s, annotations]);
    onChangeAnnotations(next);
  };

  const placeExpressStamp = (variant: StampVariant) => {
    const today = new Date().toLocaleDateString('fr-FR');
    const config: Record<
      StampVariant,
      { label: string; w: number; h: number; color: string }
    > = {
      check: { label: 'Coche', w: 0.045, h: 0.032, color: '#176B5E' },
      date: { label: `Le ${today}`, w: 0.19, h: 0.036, color: '#15221E' },
      approved: { label: 'Lu et approuvé', w: 0.25, h: 0.04, color: '#176B5E' },
      agreed: { label: 'Bon pour accord', w: 0.26, h: 0.04, color: '#1D4ED8' },
    };
    const c = config[variant];
    const ann: MargeAnnotation = {
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      page,
      type: 'stamp',
      variant,
      label: c.label,
      x: 0.36,
      y: 0.44,
      w: c.w,
      h: c.h,
      color: c.color,
      createdAt: Date.now(),
    };
    commitAnnotations([...annotations, ann]);
    setSelectedAnnId(ann.id);
    setActiveTool('select');
    setShowExpressMenu(false);
    onNotify(`Tampon « ${c.label} » posé — déplacez-le où vous voulez sur la page.`, 'success');
  };

  const placeSavedSignature = (slot: MargeSignatureSlot) => {
    const ann: MargeAnnotation = {
      id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      page,
      type: 'signature',
      x: 0.14,
      y: 0.68,
      w: slot.id === 'initials' ? 0.15 : 0.28,
      h: slot.id === 'initials' ? 0.075 : 0.1,
      dataUrl: slot.dataUrl,
      label: slot.label,
      createdAt: Date.now(),
    };
    commitAnnotations([...annotations, ann]);
    setSelectedAnnId(ann.id);
    setActiveTool('select');
    setShowExpressMenu(false);
    onNotify(`${slot.label} posée — glissez-la pour l’ajuster.`, 'success');
  };

  const handleRunSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) {
      setSearchHits([]);
      return;
    }
    setSearching(true);
    try {
      const hits = await searchPdfText(pdf, searchQuery);
      setSearchHits(hits);
      if (hits.length > 0) {
        goToPage(hits[0].page);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleFitWidth = async () => {
    const container = containerRef.current;
    if (!container) return;
    const p = await pdf.getPage(page);
    const vp = p.getViewport({ scale: 1, rotation: (p.rotate + extraRotation) % 360 });
    const available = Math.max(300, container.clientWidth - (doublePage ? 100 : 64));
    const targetScale = (doublePage ? available / 2 : available) / vp.width;
    setScale(Math.min(2.4, Math.max(0.5, Number(targetScale.toFixed(2)))));
  };

  const handleExportAnnotatedPdf = async () => {
    setShowExportMenu(false);
    setExporting(true);
    try {
      const blob = await exportAnnotatedPdfBlob(originalBlob, annotations);
      const base = doc.title.replace(/\.pdf$/i, '');
      triggerBlobDownload(blob, `${base}-annote.pdf`);
      const hasRedactions = annotations.some((a) => a.type === 'redact');
      onNotify(
        hasRedactions
          ? 'PDF exporté avec vos annotations et caviardages définitivement aplatis.'
          : 'PDF annoté téléchargé.',
        'success',
      );
    } catch {
      onNotify('Impossible de générer le PDF annoté.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const handleExportPng = async () => {
    setShowExportMenu(false);
    setExporting(true);
    try {
      const blob = await exportPageAsPngBlob(pdf, page, annotations, extraRotation);
      const base = doc.title.replace(/\.pdf$/i, '');
      triggerBlobDownload(blob, `${base}-page-${page}.png`);
      onNotify(`Page ${page} exportée en PNG.`, 'success');
    } finally {
      setExporting(false);
    }
  };

  const handleExportReadingSheet = (sendToKarneto: boolean) => {
    setShowExportMenu(false);
    const md = buildReadingSheetMarkdown(doc, annotations);
    const base = doc.title.replace(/\.pdf$/i, '');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    if (sendToKarneto) {
      sendToAppInbox({
        sourceAppId: 'marge',
        targetAppId: 'karneto',
        file: blob,
        name: `Fiche-${base}.md`,
        note: `Fiche de lecture exportée depuis Marge (${annotations.length} annotations)`,
      });
      onNotify(`Fiche de lecture envoyée vers la boîte de réception de Karneto.`, 'success');
      onJumpToKarneto();
    } else {
      triggerBlobDownload(blob, `Fiche-${base}.md`);
      onNotify('Fiche de lecture Markdown téléchargée.', 'success');
    }
  };

  const groupedAnnotations = useMemo(() => {
    const map = new Map<number, MargeAnnotation[]>();
    for (const ann of annotations) {
      if (!map.has(ann.page)) map.set(ann.page, []);
      map.get(ann.page)!.push(ann);
    }
    return Array.from(map.entries()).sort((a, b) => a[0] - b[0]);
  }, [annotations]);

  const visiblePages =
    doublePage && page + 1 <= pdf.numPages ? [page, page + 1] : [page];

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] md:h-[calc(100vh-7rem)] -m-4 md:-m-8 bg-[var(--sk-bg)]">
      {/* Top Reader Toolbar */}
      <div className="px-3 md:px-4 py-2 border-b border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBackToLibrary}
            className="inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Bibliothèque</span>
          </button>

          <button
            type="button"
            onClick={() => setShowThumbs((v) => !v)}
            aria-pressed={showThumbs}
            title="Afficher les vignettes de pages"
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-lg cursor-pointer ${
              showThumbs
                ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <PanelLeft className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Vignettes</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSearch((v) => !v);
              window.setTimeout(() => searchInputRef.current?.focus(), 20);
            }}
            aria-pressed={showSearch}
            title="Rechercher dans le PDF (Ctrl+F)"
            className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
              showSearch
                ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center Pagination & Zoom */}
        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]">
            <button
              type="button"
              onClick={() => goToPage(page - (doublePage ? 2 : 1))}
              disabled={page <= 1}
              aria-label="Page précédente"
              className="w-7 h-7 flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 text-xs font-mono-tabular font-medium whitespace-nowrap">
              {page} / {pdf.numPages}
            </span>
            <button
              type="button"
              onClick={() => goToPage(page + (doublePage ? 2 : 1))}
              disabled={page >= pdf.numPages}
              aria-label="Page suivante"
              className="w-7 h-7 flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="hidden sm:inline-flex items-center rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]">
            <button
              type="button"
              onClick={() => setScale((s) => Math.max(0.5, Number((s - 0.15).toFixed(2))))}
              aria-label="Zoom arrière"
              className="w-7 h-7 flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => void handleFitWidth()}
              title="Ajuster à la largeur"
              className="px-2 text-xs font-mono-tabular font-medium hover:text-[var(--sk-accent)] cursor-pointer"
            >
              {Math.round(scale * 100)}%
            </button>
            <button
              type="button"
              onClick={() => setScale((s) => Math.min(2.4, Number((s + 0.15).toFixed(2))))}
              aria-label="Zoom avant"
              className="w-7 h-7 flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right Reading Modes & Actions */}
        <div className="flex items-center gap-1 relative">
          <button
            type="button"
            onClick={() => setDoublePage((v) => !v)}
            aria-pressed={doublePage}
            title="Lecture double page"
            className={`hidden md:flex w-8 h-8 rounded-lg items-center justify-center cursor-pointer ${
              doublePage
                ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-accent)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <Columns2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setExtraRotation((r) => (r + 90) % 360)}
            title="Pivoter l’affichage"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setInvertReading((v) => !v)}
            aria-pressed={invertReading}
            title="Mode lecture inversé (confort nocturne)"
            className={`w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer ${
              invertReading
                ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-accent)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <Contrast className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setFocusRuler((v) => !v)}
            aria-pressed={focusRuler}
            title="Règle de lecture (Focus)"
            className={`inline-flex items-center gap-1 px-2 h-8 text-xs font-medium rounded-lg cursor-pointer ${
              focusRuler
                ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <ScanLine className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Règle focus</span>
          </button>

          <button
            type="button"
            onClick={onOpenOrganizer}
            title="Organiser, pivoter ou extraire les pages"
            className="inline-flex items-center gap-1 px-2.5 h-8 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
            <span className="hidden lg:inline">Pages</span>
          </button>

          {/* Outils PDF Dropdown (Filigrane, Compresser, Découper, Numéroter) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowToolkitMenu((v) => !v)}
              title="Filigrane, compresser, découper, numéroter"
              className={`inline-flex items-center gap-1 px-2.5 h-8 text-xs font-medium rounded-lg border cursor-pointer ${
                showToolkitMenu
                  ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                  : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Outils PDF</span>
            </button>

            {showToolkitMenu && (
              <>
                <div
                  onClick={() => setShowToolkitMenu(false)}
                  className="fixed inset-0 z-30"
                />
                <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl p-1.5 z-40 space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setShowToolkitMenu(false);
                      onOpenToolkit('watermark');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4 text-[var(--sk-accent)] shrink-0" />
                    <div>
                      <p className="font-semibold">Filigrane anti-usurpation</p>
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Protéger un justificatif avant envoi
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowToolkitMenu(false);
                      onOpenToolkit('compress');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <Minimize2 className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    <div>
                      <p className="font-semibold">Compresser / Alléger</p>
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Réduire le poids pour mail ou portail
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowToolkitMenu(false);
                      onOpenToolkit('split');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <Scissors className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    <div>
                      <p className="font-semibold">Découper (Split)</p>
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Plages, toutes les X pages ou ZIP
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowToolkitMenu(false);
                      onOpenToolkit('numbers');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <Hash className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    <div>
                      <p className="font-semibold">Numéroter les pages</p>
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Pied de page automatique (1 / N…)
                      </p>
                    </div>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowCarnet((v) => !v)}
            aria-pressed={showCarnet}
            title="Ouvrir le Carnet de Marge"
            className={`inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-lg border cursor-pointer ${
              showCarnet
                ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            <BookOpenText className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Carnet</span>
            {annotations.length > 0 && (
              <span className="font-mono-tabular text-[11px]">{annotations.length}</span>
            )}
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              type="button"
              disabled={exporting}
              onClick={() => setShowExportMenu((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 h-8 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{exporting ? 'Export…' : 'Exporter'}</span>
            </button>

            {showExportMenu && (
              <>
                <div
                  onClick={() => setShowExportMenu(false)}
                  className="fixed inset-0 z-30"
                />
                <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl p-1.5 z-40 space-y-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleExportAnnotatedPdf()}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <FileDown className="w-4 h-4 text-[var(--sk-accent)] shrink-0" />
                    <div>
                      <p className="font-semibold">PDF annoté / caviardé</p>
                      <p className="text-[11px] text-[var(--sk-muted)]">
                        Annotations gravées, caviardage définitif
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setShowExportMenu(false);
                      triggerBlobDownload(
                        originalBlob,
                        doc.title.endsWith('.pdf') ? doc.title : `${doc.title}.pdf`,
                      );
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    <span>PDF original (sans annotations)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleExportPng()}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <ImageDown className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    <span>Page {page} en image PNG</span>
                  </button>

                  <div className="my-1 border-t border-[var(--sk-border)]" />

                  <button
                    type="button"
                    onClick={() => handleExportReadingSheet(false)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] text-left cursor-pointer"
                  >
                    <BookOpenText className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    <span>Fiche de lecture (.md)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleExportReadingSheet(true)}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg hover:bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-medium text-left cursor-pointer"
                  >
                    <Send className="w-4 h-4 shrink-0" />
                    <span>Envoyer la fiche vers Karneto</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Inline Full-Text Search Bar */}
      {showSearch && (
        <div className="px-4 py-2.5 border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/80 space-y-2">
          <form onSubmit={(e) => void handleRunSearch(e)} className="flex items-center gap-2">
            <Search className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Rechercher un mot dans le texte du PDF…"
              className="flex-1 h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            <button
              type="submit"
              disabled={searching}
              className="px-3 h-8 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] cursor-pointer"
            >
              {searching ? 'Recherche…' : 'Chercher'}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowSearch(false);
                setSearchHits([]);
              }}
              aria-label="Fermer la recherche"
              className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </form>

          {searchHits.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {searchHits.map((hit) => (
                <button
                  key={hit.page}
                  type="button"
                  onClick={() => goToPage(hit.page)}
                  className={`px-2.5 py-1 text-[11px] rounded-md border shrink-0 text-left cursor-pointer ${
                    hit.page === page
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                      : 'border-[var(--sk-border)] bg-[var(--sk-surface)]'
                  }`}
                >
                  <span className="font-mono-tabular font-semibold">p.{hit.page}</span> ·{' '}
                  <span className="text-[var(--sk-muted)]">{hit.snippet.slice(0, 48)}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Reader Body: Thumbnails + Annotation Palette + Stage + Carnet */}
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        {/* Left Thumbnails Rail */}
        {showThumbs && (
          <aside className="hidden sm:flex flex-col w-36 shrink-0 border-r border-[var(--sk-border)] bg-[var(--sk-surface)]/70 overflow-y-auto p-2.5 gap-2.5">
            {Array.from({ length: pdf.numPages }, (_, i) => i + 1).map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => goToPage(num)}
                className={`p-1.5 rounded-lg border flex flex-col items-center gap-1 cursor-pointer transition-colors ${
                  num === page
                    ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/40'
                    : 'border-[var(--sk-border)] hover:border-[var(--sk-border-strong)]'
                }`}
              >
                <div className="w-full aspect-[3/4] bg-white rounded-xs overflow-hidden flex items-center justify-center">
                  {thumbs[num] ? (
                    <img
                      src={thumbs[num]}
                      alt={`Miniature page ${num}`}
                      className="max-w-full max-h-full object-contain"
                    />
                  ) : (
                    <span className="text-[10px] font-mono-tabular text-[var(--sk-muted)]">
                      {num}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-mono-tabular font-medium">{num}</span>
              </button>
            ))}
          </aside>
        )}

        {/* Center Canvas Area + Floating Tool Palette */}
        <div className="flex-1 flex flex-col min-w-0 min-h-0 relative">
          {/* Annotation Palette Bar */}
          <div className="px-3 py-2 border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/75 flex items-center justify-between gap-2 overflow-x-auto">
            <div className="flex items-center gap-1 shrink-0">
              {(
                [
                  { id: 'select', label: 'Sélection', icon: MousePointer2 },
                  { id: 'highlight', label: 'Surligner', icon: Highlighter },
                  { id: 'redact', label: 'Caviarder', icon: EyeOff },
                  { id: 'text', label: 'Texte', icon: Type },
                  { id: 'note', label: 'Note', icon: MessageSquarePlus },
                  { id: 'draw', label: 'Dessin', icon: Pencil },
                ] as Array<{ id: AnnotationTool; label: string; icon: typeof Pencil }>
              ).map((tool) => {
                const Icon = tool.icon;
                const active = activeTool === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(tool.id);
                      setShowExpressMenu(false);
                    }}
                    title={tool.label}
                    className={`inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-lg whitespace-nowrap transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--sk-accent)] text-[var(--sk-accent-ink)]'
                        : 'text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span className="hidden md:inline">{tool.label}</span>
                  </button>
                );
              })}

              {activeTool === 'highlight' && (
                <div className="inline-flex items-center gap-1.5 px-2 ml-1 border-l border-[var(--sk-border)]">
                  {HIGHLIGHT_COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setHighlightColor(c.hex)}
                      title={c.label}
                      aria-label={`Surligneur ${c.label}`}
                      style={{ backgroundColor: c.hex }}
                      className={`w-4 h-4 rounded-full cursor-pointer border-2 ${
                        highlightColor === c.hex
                          ? 'border-[var(--sk-ink)] scale-110'
                          : 'border-transparent'
                      }`}
                    />
                  ))}
                </div>
              )}

              <div className="h-5 w-px bg-[var(--sk-border)] mx-1" />

              {/* Trousse Administratif Express + Signatures */}
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setShowExpressMenu((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 h-8 text-xs font-medium rounded-lg border whitespace-nowrap cursor-pointer ${
                    showExpressMenu
                      ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                      : 'border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)]'
                  }`}
                >
                  <Stamp className="w-3.5 h-3.5" />
                  <span>Signer &amp; Tampons</span>
                </button>

                {showExpressMenu && (
                  <>
                    <div
                      onClick={() => setShowExpressMenu(false)}
                      className="fixed inset-0 z-30"
                    />
                    <div className="fixed md:absolute left-4 md:left-0 mt-1.5 w-64 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl p-2 z-40 space-y-2 text-xs">
                      <p className="px-2 pt-1 text-[11px] font-semibold text-[var(--sk-muted)]">
                        Trousse administratif express
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => placeExpressStamp('date')}
                          className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <CalendarDays className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
                          <span>Date du jour</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => placeExpressStamp('check')}
                          className="flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                          <span>Coche ✓</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => placeExpressStamp('approved')}
                          className="col-span-2 text-left px-2.5 py-2 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] font-medium cursor-pointer"
                        >
                          Tampon « Lu et approuvé »
                        </button>
                        <button
                          type="button"
                          onClick={() => placeExpressStamp('agreed')}
                          className="col-span-2 text-left px-2.5 py-2 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] font-medium cursor-pointer"
                        >
                          Tampon « Bon pour accord »
                        </button>
                      </div>

                      <div className="border-t border-[var(--sk-border)] pt-2 space-y-1.5">
                        <p className="px-2 text-[11px] font-semibold text-[var(--sk-muted)]">
                          Signatures enregistrées
                        </p>
                        {signatures.map((slot) => (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => placeSavedSignature(slot)}
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                          >
                            <span className="font-medium">Poser {slot.label}</span>
                            <img
                              src={slot.dataUrl}
                              alt={slot.label}
                              className="h-6 max-w-[70px] object-contain bg-white rounded px-1"
                            />
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setShowExpressMenu(false);
                            onOpenSignatureModal();
                          }}
                          className="w-full flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-lg bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-medium hover:opacity-90 cursor-pointer"
                        >
                          <PenTool className="w-3.5 h-3.5" />
                          <span>
                            {signatures.length > 0
                              ? 'Gérer signature / paraphe'
                              : 'Dessiner ma signature'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleUndo}
                disabled={undoStack.length === 0}
                title="Annuler (Ctrl+Z)"
                aria-label="Annuler"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0}
                title="Rétablir (Ctrl+Y)"
                aria-label="Rétablir"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Contextual Hint Strip for Redaction or Focus Ruler */}
          {activeTool === 'redact' && (
            <div className="px-4 py-1.5 bg-[#15221E] text-white text-xs flex items-center justify-between">
              <span>
                Mode Caviardage actif : tracez un rectangle sur une donnée sensible. Elle sera
                définitivement aplatie et illisible à l’export PDF.
              </span>
              <button
                type="button"
                onClick={() => setActiveTool('select')}
                className="underline ml-3 shrink-0 cursor-pointer"
              >
                Terminer
              </button>
            </div>
          )}

          {/* Scrollable PDF Page Canvas Area */}
          <div
            ref={containerRef}
            className="flex-1 overflow-auto p-4 md:p-8 flex justify-center items-start gap-5"
          >
            {visiblePages.map((pNum) => (
              <PdfPageStage
                key={`${doc.id}-${pNum}`}
                pdf={pdf}
                pageNumber={pNum}
                scale={scale}
                extraRotation={extraRotation}
                invertReading={invertReading}
                focusRuler={focusRuler}
                activeTool={activeTool}
                highlightColor={highlightColor}
                annotations={annotations}
                selectedAnnId={selectedAnnId}
                onSelectAnn={setSelectedAnnId}
                onAddAnnotation={handleAddAnnotation}
                onUpdateAnnotation={handleUpdateAnnotation}
                onDeleteAnnotation={handleDeleteAnnotation}
                onRequestTextAt={(p, x, y, kind) =>
                  setPendingEntry({ page: p, x, y, kind, value: '' })
                }
              />
            ))}
          </div>
        </div>

        {/* Right Panel: Carnet de Marge (Reading Sheet & Annotations) */}
        {showCarnet && (
          <aside className="w-80 max-w-[85vw] shrink-0 border-l border-[var(--sk-border)] bg-[var(--sk-surface)] flex flex-col overflow-hidden">
            <div className="px-4 h-12 border-b border-[var(--sk-border)] flex items-center justify-between">
              <h2 className="text-xs font-semibold">Carnet de Marge</h2>
              <button
                type="button"
                onClick={() => setShowCarnet(false)}
                aria-label="Fermer le Carnet de Marge"
                className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-5">
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-[var(--sk-muted)] block">
                  Synthèse du document
                </label>
                <textarea
                  value={doc.readingNote}
                  onChange={(e) => onChangeReadingNote(e.target.value)}
                  rows={3}
                  placeholder="Vos notes clés sur ce document…"
                  className="w-full p-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] resize-y leading-relaxed"
                />
              </div>

              <div className="space-y-3">
                <p className="text-[11px] font-semibold text-[var(--sk-muted)]">
                  Annotations ({annotations.length})
                </p>

                {groupedAnnotations.length === 0 ? (
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                    Vos surlignages, notes, tampons et caviardages apparaîtront ici, classés par
                    page.
                  </p>
                ) : (
                  groupedAnnotations.map(([pNum, items]) => (
                    <div key={pNum} className="space-y-1.5">
                      <button
                        type="button"
                        onClick={() => goToPage(pNum)}
                        className="text-[11px] font-mono-tabular font-semibold text-[var(--sk-accent)] hover:underline cursor-pointer"
                      >
                        Page {pNum}
                      </button>
                      <div className="space-y-1.5">
                        {items.map((ann) => (
                          <div
                            key={ann.id}
                            className={`rounded-lg border p-2.5 text-xs space-y-1.5 ${
                              selectedAnnId === ann.id
                                ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/30'
                                : 'border-[var(--sk-border)] bg-[var(--sk-bg)]/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  goToPage(ann.page);
                                  setSelectedAnnId(ann.id);
                                }}
                                className="font-semibold text-left truncate hover:text-[var(--sk-accent)] cursor-pointer"
                              >
                                {ann.type === 'highlight' && 'Surlignage'}
                                {ann.type === 'redact' && 'Zone caviardée'}
                                {ann.type === 'note' && 'Note ancrée'}
                                {ann.type === 'text' && 'Texte ajouté'}
                                {ann.type === 'stamp' && `Tampon · ${ann.label}`}
                                {ann.type === 'signature' && ann.label}
                                {ann.type === 'draw' && 'Tracé libre'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteAnnotation(ann.id)}
                                aria-label="Supprimer l’annotation"
                                className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            {(ann.type === 'note' || ann.type === 'text') && (
                              <textarea
                                value={ann.text}
                                onChange={(e) =>
                                  handleUpdateAnnotation(ann.id, { text: e.target.value })
                                }
                                rows={2}
                                className="w-full p-1.5 text-xs rounded border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                              />
                            )}

                            {ann.type === 'highlight' && (
                              <input
                                type="text"
                                value={ann.note ?? ''}
                                onChange={(e) =>
                                  handleUpdateAnnotation(ann.id, { note: e.target.value })
                                }
                                placeholder="Ajouter un commentaire sur ce passage…"
                                className="w-full h-7 px-2 text-xs rounded border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="p-3 border-t border-[var(--sk-border)] space-y-2">
              <button
                type="button"
                onClick={() => handleExportReadingSheet(true)}
                className="w-full inline-flex items-center justify-center gap-1.5 h-9 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Envoyer la fiche vers Karneto</span>
              </button>
              <button
                type="button"
                onClick={() => handleExportReadingSheet(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 h-8 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Télécharger en Markdown (.md)</span>
              </button>
            </div>
          </aside>
        )}
      </div>

      {/* Inline Text / Note Entry Modal */}
      {pendingEntry && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingEntry(null)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => {
              e.preventDefault();
              const clean = pendingEntry.value.trim();
              if (!clean) return;
              if (pendingEntry.kind === 'text') {
                handleAddAnnotation({
                  id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  page: pendingEntry.page,
                  type: 'text',
                  x: pendingEntry.x,
                  y: pendingEntry.y,
                  text: clean,
                  color: '#15221E',
                  fontSize: 0.017,
                  createdAt: Date.now(),
                });
              } else {
                handleAddAnnotation({
                  id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                  page: pendingEntry.page,
                  type: 'note',
                  x: pendingEntry.x,
                  y: pendingEntry.y,
                  text: clean,
                  color: '#C2593F',
                  createdAt: Date.now(),
                });
                setShowCarnet(true);
              }
              setPendingEntry(null);
              setActiveTool('select');
            }}
            className="max-w-sm w-full rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4"
          >
            <h3 className="text-sm font-semibold">
              {pendingEntry.kind === 'text' ? 'Ajouter du texte sur la page' : 'Ajouter une note ancrée'}
            </h3>
            <textarea
              autoFocus
              rows={3}
              value={pendingEntry.value}
              onChange={(e) =>
                setPendingEntry((prev) => (prev ? { ...prev, value: e.target.value } : null))
              }
              placeholder={
                pendingEntry.kind === 'text'
                  ? 'Texte à écrire directement sur le PDF…'
                  : 'Votre commentaire pour le Carnet de Marge…'
              }
              className="w-full p-2.5 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingEntry(null)}
                className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={!pendingEntry.value.trim()}
                className="px-4 py-1.5 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] disabled:opacity-40 cursor-pointer"
              >
                Poser
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
