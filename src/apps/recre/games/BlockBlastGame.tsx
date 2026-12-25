import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

const GRID_SIZE = 8;

interface BlockPiece {
  id: string;
  cells: Array<[number, number]>;
  color: string;
}

const PIECE_LIBRARY: Array<{ cells: Array<[number, number]>; color: string }> = [
  { cells: [[0, 0]], color: '#F59E0B' },
  { cells: [[0, 0], [0, 1]], color: '#38BDF8' },
  { cells: [[0, 0], [1, 0]], color: '#38BDF8' },
  { cells: [[0, 0], [0, 1], [0, 2]], color: '#10B981' },
  { cells: [[0, 0], [1, 0], [2, 0]], color: '#10B981' },
  { cells: [[0, 0], [0, 1], [0, 2], [0, 3]], color: '#06B6D4' },
  { cells: [[0, 0], [1, 0], [2, 0], [3, 0]], color: '#06B6D4' },
  { cells: [[0, 0], [0, 1], [1, 0], [1, 1]], color: '#EAB308' },
  { cells: [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], color: '#EC4899' },
  {
    cells: [
      [0, 0], [0, 1], [0, 2],
      [1, 0], [1, 1], [1, 2],
      [2, 0], [2, 1], [2, 2],
    ],
    color: '#8B5CF6',
  },
  { cells: [[0, 0], [1, 0], [1, 1]], color: '#F97316' },
  { cells: [[0, 1], [1, 0], [1, 1]], color: '#F97316' },
  { cells: [[0, 0], [0, 1], [1, 0]], color: '#EF4444' },
  { cells: [[0, 0], [0, 1], [1, 1]], color: '#EF4444' },
  { cells: [[0, 0], [1, 0], [2, 0], [2, 1]], color: '#6366F1' },
  { cells: [[0, 1], [1, 1], [2, 1], [2, 0]], color: '#6366F1' },
  { cells: [[0, 1], [1, 0], [1, 1], [1, 2]], color: '#A855F7' },
  { cells: [[0, 0], [0, 1], [1, 1], [1, 2]], color: '#22C55E' },
  { cells: [[0, 1], [0, 2], [1, 0], [1, 1]], color: '#14B8A6' },
];

interface BlockBlastState {
  grid: Array<Array<string | null>>;
  tray: Array<BlockPiece | null>;
  score: number;
  combo: number;
  clearedLines: number;
  gameOver: boolean;
}

function emptyGrid(): Array<Array<string | null>> {
  return Array.from({ length: GRID_SIZE }, () => Array(GRID_SIZE).fill(null));
}

function randomTray(): BlockPiece[] {
  return Array.from({ length: 3 }, (_, idx) => {
    const pick = PIECE_LIBRARY[Math.floor(Math.random() * PIECE_LIBRARY.length)];
    return {
      id: `p-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      cells: pick.cells,
      color: pick.color,
    };
  });
}

function canPlace(
  grid: Array<Array<string | null>>,
  piece: BlockPiece,
  baseR: number,
  baseC: number,
): boolean {
  for (const [dr, dc] of piece.cells) {
    const r = baseR + dr;
    const c = baseC + dc;
    if (r < 0 || r >= GRID_SIZE || c < 0 || c >= GRID_SIZE) return false;
    if (grid[r][c] !== null) return false;
  }
  return true;
}

function hasAnyValidPlacement(
  grid: Array<Array<string | null>>,
  tray: Array<BlockPiece | null>,
): boolean {
  for (const piece of tray) {
    if (!piece) continue;
    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        if (canPlace(grid, piece, r, c)) return true;
      }
    }
  }
  return false;
}

function createInitial(): BlockBlastState {
  return {
    grid: emptyGrid(),
    tray: randomTray(),
    score: 0,
    combo: 0,
    clearedLines: 0,
    gameOver: false,
  };
}

export function BlockBlastGame({ theme, soundEnabled, onOutcome }: RecreGameProps) {
  const [state, setState] = useState<BlockBlastState>(() => {
    const saved = loadSavedGame<BlockBlastState>('blockblast');
    return saved && saved.grid?.length === GRID_SIZE && !saved.gameOver ? saved : createInitial();
  });
  const [selectedIdx, setSelectedIdx] = useState<number>(0);
  const [hoverCell, setHoverCell] = useState<[number, number] | null>(null);
  const [flashMessage, setFlashMessage] = useState<string | null>(null);
  const reportedRef = useRef(false);

  // Keep selectedIdx pointing to an available piece in the tray
  useEffect(() => {
    if (state.tray[selectedIdx] === null) {
      const nextValid = state.tray.findIndex((p) => p !== null);
      if (nextValid >= 0) setSelectedIdx(nextValid);
    }
  }, [state.tray, selectedIdx]);

  useEffect(() => {
    if (!state.gameOver && state.score > 0) saveGameState('blockblast', state);
    else if (state.gameOver) clearSavedGame('blockblast');
  }, [state]);

  const activePiece = state.tray[selectedIdx] ?? null;

  // Compute preview cells + rows/cols that would clear if placed at hoverCell
  const preview = useMemo(() => {
    if (!activePiece || !hoverCell) return null;
    const [br, bc] = hoverCell;
    const valid = canPlace(state.grid, activePiece, br, bc);
    const cellSet = new Set(activePiece.cells.map(([dr, dc]) => `${br + dr},${bc + dc}`));
    const willClearRows = new Set<number>();
    const willClearCols = new Set<number>();

    if (valid) {
      for (let r = 0; r < GRID_SIZE; r++) {
        let full = true;
        for (let c = 0; c < GRID_SIZE; c++) {
          if (state.grid[r][c] === null && !cellSet.has(`${r},${c}`)) {
            full = false;
            break;
          }
        }
        if (full) willClearRows.add(r);
      }
      for (let c = 0; c < GRID_SIZE; c++) {
        let full = true;
        for (let r = 0; r < GRID_SIZE; r++) {
          if (state.grid[r][c] === null && !cellSet.has(`${r},${c}`)) {
            full = false;
            break;
          }
        }
        if (full) willClearCols.add(c);
      }
    }

    return { valid, cellSet, willClearRows, willClearCols };
  }, [activePiece, hoverCell, state.grid]);

  const handlePlaceAt = (baseR: number, baseC: number) => {
    if (state.gameOver || !activePiece) return;
    if (!canPlace(state.grid, activePiece, baseR, baseC)) {
      playRecreSfx('tap', soundEnabled);
      return;
    }

    const nextGrid = state.grid.map((row) => [...row]);
    for (const [dr, dc] of activePiece.cells) {
      nextGrid[baseR + dr][baseC + dc] = activePiece.color;
    }

    // Detect full rows & columns simultaneously
    const fullRows: number[] = [];
    const fullCols: number[] = [];
    for (let r = 0; r < GRID_SIZE; r++) {
      if (nextGrid[r].every((v) => v !== null)) fullRows.push(r);
    }
    for (let c = 0; c < GRID_SIZE; c++) {
      let full = true;
      for (let r = 0; r < GRID_SIZE; r++) {
        if (nextGrid[r][c] === null) {
          full = false;
          break;
        }
      }
      if (full) fullCols.push(c);
    }

    for (const r of fullRows) {
      for (let c = 0; c < GRID_SIZE; c++) nextGrid[r][c] = null;
    }
    for (const c of fullCols) {
      for (let r = 0; r < GRID_SIZE; r++) nextGrid[r][c] = null;
    }

    const linesNow = fullRows.length + fullCols.length;
    const nextCombo = linesNow > 0 ? state.combo + 1 : 0;
    const linePoints = linesNow > 0 ? linesNow * 100 * linesNow + nextCombo * 50 : 0;
    const nextScore = state.score + activePiece.cells.length * 10 + linePoints;

    let nextTray = state.tray.map((p, idx) => (idx === selectedIdx ? null : p));
    if (nextTray.every((p) => p === null)) {
      nextTray = randomTray();
    }

    const over = !hasAnyValidPlacement(nextGrid, nextTray);

    if (linesNow > 0) {
      playRecreSfx('clear', soundEnabled);
      setFlashMessage(
        linesNow >= 2
          ? `Super combo ×${linesNow} (+${linePoints})`
          : nextCombo >= 2
            ? `Série ×${nextCombo} (+${linePoints})`
            : `Ligne effacée (+${linePoints})`,
      );
      window.setTimeout(() => setFlashMessage(null), 1100);
    } else {
      playRecreSfx('drop', soundEnabled);
    }

    if (over && !reportedRef.current) {
      reportedRef.current = true;
      playRecreSfx('lose', soundEnabled);
      onOutcome({ won: nextScore >= 1000, score: nextScore });
    }

    setHoverCell(null);
    setState({
      grid: nextGrid,
      tray: nextTray,
      score: nextScore,
      combo: nextCombo,
      clearedLines: state.clearedLines + linesNow,
      gameOver: over,
    });
  };

  const handleRestart = () => {
    clearSavedGame('blockblast');
    reportedRef.current = false;
    setSelectedIdx(0);
    setHoverCell(null);
    setFlashMessage(null);
    setState(createInitial());
    playRecreSfx('tap', soundEnabled);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
          <span className="text-[var(--sk-muted)]">
            Score : <strong className="text-[var(--sk-ink)] text-sm">{state.score}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Lignes : <strong className="text-[var(--sk-ink)]">{state.clearedLines}</strong>
          </span>
          {flashMessage && (
            <span className="font-semibold text-[#C96A2B]">{flashMessage}</span>
          )}
        </div>

        <button
          type="button"
          onClick={handleRestart}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Nouvelle partie</span>
        </button>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 ${theme.boardClass}`}
      >
        {/* 8×8 Block Blast Grid */}
        <div
          onMouseLeave={() => setHoverCell(null)}
          className="relative w-full max-w-[400px] aspect-square p-2.5 rounded-2xl bg-[#10131C] border border-white/15 shadow-2xl select-none"
        >
          <div className="grid grid-cols-8 gap-1.5 w-full h-full">
            {state.grid.map((row, r) =>
              row.map((color, c) => {
                const key = `${r},${c}`;
                const inGhost = preview?.cellSet.has(key);
                const willClear =
                  preview?.valid && (preview.willClearRows.has(r) || preview.willClearCols.has(c));

                return (
                  <button
                    key={key}
                    type="button"
                    onMouseEnter={() => setHoverCell([r, c])}
                    onClick={() => handlePlaceAt(r, c)}
                    aria-label={`Case ${r + 1}, ${c + 1}`}
                    style={
                      color
                        ? { backgroundColor: willClear ? '#FBBF24' : color }
                        : inGhost && activePiece
                          ? {
                              backgroundColor: preview?.valid
                                ? `${activePiece.color}88`
                                : 'rgba(239,68,68,0.35)',
                            }
                          : undefined
                    }
                    className={`rounded-lg transition-all cursor-pointer ${
                      color
                        ? 'shadow-[inset_0_2px_0_rgba(255,255,255,0.35),inset_0_-2px_0_rgba(0,0,0,0.3)]'
                        : inGhost
                          ? preview?.valid
                            ? 'ring-2 ring-white/60'
                            : 'ring-2 ring-red-400'
                          : 'bg-white/[0.06] hover:bg-white/[0.11]'
                    } ${willClear ? 'ring-2 ring-amber-200 scale-[0.96]' : ''}`}
                  />
                );
              }),
            )}
          </div>

          {state.gameOver && (
            <div className="absolute inset-0 rounded-2xl bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
              <p className="text-lg font-bold">Plus de place pour vos pièces</p>
              <p className="text-xs text-white/80 font-mono-tabular">
                Score final : {state.score} · {state.clearedLines} lignes effacées
              </p>
              <button
                type="button"
                onClick={handleRestart}
                className="px-4 py-2 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-xs font-semibold cursor-pointer"
              >
                Rejouer
              </button>
            </div>
          )}
        </div>

        {/* Tray of 3 Pieces */}
        <div className="w-full max-w-[340px] lg:max-w-[230px] space-y-3">
          <p className={`text-xs font-semibold ${theme.boardTextClass}`}>
            Pièces disponibles (cliquez pour choisir, puis posez sur la grille)
          </p>
          <div className="grid grid-cols-3 lg:grid-cols-1 gap-2.5">
            {state.tray.map((piece, idx) => {
              const isSelected = idx === selectedIdx && piece !== null;
              return (
                <button
                  key={piece?.id ?? `empty-${idx}`}
                  type="button"
                  disabled={!piece}
                  onClick={() => {
                    if (piece) {
                      setSelectedIdx(idx);
                      playRecreSfx('tap', soundEnabled);
                    }
                  }}
                  className={`h-24 rounded-xl border-2 flex items-center justify-center p-3 transition-all ${
                    !piece
                      ? 'bg-black/15 border-white/10 opacity-40 cursor-default'
                      : isSelected
                        ? 'bg-black/45 border-amber-400 ring-2 ring-amber-400/40 scale-[1.02] cursor-pointer shadow-lg'
                        : 'bg-black/25 border-white/15 hover:border-white/35 cursor-pointer'
                  }`}
                >
                  {piece ? (
                    <PieceThumbnail piece={piece} />
                  ) : (
                    <span className="text-[11px] text-white/40">Posée</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <p className="text-xs text-[var(--sk-muted)]">
        Complétez une ligne ou une colonne entière pour la faire éclater. Enchaîner plusieurs
        lignes d’un coup multiplie les points !
      </p>
    </div>
  );
}

function PieceThumbnail({ piece }: { piece: BlockPiece }) {
  const maxR = Math.max(...piece.cells.map(([r]) => r)) + 1;
  const maxC = Math.max(...piece.cells.map(([, c]) => c)) + 1;
  const set = new Set(piece.cells.map(([r, c]) => `${r},${c}`));
  return (
    <div
      className="grid gap-1"
      style={{ gridTemplateColumns: `repeat(${maxC}, 18px)` }}
    >
      {Array.from({ length: maxR }, (_, r) =>
        Array.from({ length: maxC }, (_, c) => (
          <div
            key={`${r}-${c}`}
            style={set.has(`${r},${c}`) ? { backgroundColor: piece.color } : undefined}
            className={`w-[18px] h-[18px] rounded-[4px] ${
              set.has(`${r},${c}`)
                ? 'shadow-[inset_0_2px_0_rgba(255,255,255,0.4)]'
                : ''
            }`}
          />
        )),
      )}
    </div>
  );
}
