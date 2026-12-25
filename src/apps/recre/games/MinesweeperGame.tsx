import { useEffect, useRef, useState } from 'react';
import { Bomb, Flag, Pickaxe, RotateCcw } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, formatElapsed, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

type MineDiff = 'easy' | 'medium' | 'hard';

const DIFF_CONFIG: Record<MineDiff, { label: string; rows: number; cols: number; mines: number }> = {
  easy: { label: 'Débutant (9×9)', rows: 9, cols: 9, mines: 10 },
  medium: { label: 'Classique (14×14)', rows: 14, cols: 14, mines: 32 },
  hard: { label: 'Expert (16×22)', rows: 16, cols: 22, mines: 65 },
};

interface MineCell {
  mine: boolean;
  revealed: boolean;
  flagged: boolean;
  adjacent: number;
}

interface MinesweeperState {
  diff: MineDiff;
  cells: MineCell[][];
  started: boolean;
  status: 'playing' | 'won' | 'lost';
  elapsedSec: number;
}

function createEmptyBoard(diff: MineDiff): MinesweeperState {
  const { rows, cols } = DIFF_CONFIG[diff];
  const cells: MineCell[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      mine: false,
      revealed: false,
      flagged: false,
      adjacent: 0,
    })),
  );
  return { diff, cells, started: false, status: 'playing', elapsedSec: 0 };
}

function populateMines(
  cells: MineCell[][],
  mines: number,
  safeR: number,
  safeC: number,
): MineCell[][] {
  const rows = cells.length;
  const cols = cells[0].length;
  const next = cells.map((row) => row.map((c) => ({ ...c })));
  const candidates: Array<[number, number]> = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (Math.abs(r - safeR) <= 1 && Math.abs(c - safeC) <= 1) continue;
      candidates.push([r, c]);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }
  for (let k = 0; k < Math.min(mines, candidates.length); k++) {
    const [r, c] = candidates[k];
    next[r][c].mine = true;
  }
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (next[r][c].mine) continue;
      let count = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && next[nr][nc].mine) {
            count++;
          }
        }
      }
      next[r][c].adjacent = count;
    }
  }
  return next;
}

function floodReveal(board: MineCell[][], startR: number, startC: number) {
  const rows = board.length;
  const cols = board[0].length;
  const stack: Array<[number, number]> = [[startR, startC]];
  while (stack.length > 0) {
    const [r, c] = stack.pop()!;
    const cell = board[r][c];
    if (cell.revealed || cell.flagged) continue;
    cell.revealed = true;
    if (cell.adjacent === 0 && !cell.mine) {
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !board[nr][nc].revealed) {
            stack.push([nr, nc]);
          }
        }
      }
    }
  }
}

const NUM_COLORS: Record<number, string> = {
  1: 'text-blue-600',
  2: 'text-emerald-700',
  3: 'text-red-600',
  4: 'text-indigo-800',
  5: 'text-amber-800',
  6: 'text-teal-700',
  7: 'text-slate-800',
  8: 'text-slate-600',
};

export function MinesweeperGame({ theme, soundEnabled, onOutcome }: RecreGameProps) {
  const [state, setState] = useState<MinesweeperState>(() => {
    const saved = loadSavedGame<MinesweeperState>('minesweeper');
    return saved && saved.cells?.length > 0 && saved.status === 'playing'
      ? saved
      : createEmptyBoard('easy');
  });
  const [flagMode, setFlagMode] = useState(false);
  const reportedRef = useRef(false);

  useEffect(() => {
    if (state.status === 'playing' && state.started) {
      saveGameState('minesweeper', state);
    } else if (state.status !== 'playing') {
      clearSavedGame('minesweeper');
    }
  }, [state]);

  useEffect(() => {
    if (!state.started || state.status !== 'playing') return;
    const id = window.setInterval(() => {
      setState((prev) =>
        prev.status === 'playing' ? { ...prev, elapsedSec: prev.elapsedSec + 1 } : prev,
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.started, state.status]);

  const handleRestart = (diff: MineDiff = state.diff) => {
    clearSavedGame('minesweeper');
    reportedRef.current = false;
    setState(createEmptyBoard(diff));
    playRecreSfx('tap', soundEnabled);
  };

  const evaluateStatus = (board: MineCell[][], elapsedSec: number): 'playing' | 'won' | 'lost' => {
    let hitMine = false;
    let unrevealedSafe = 0;
    for (const row of board) {
      for (const cell of row) {
        if (cell.mine && cell.revealed) hitMine = true;
        if (!cell.mine && !cell.revealed) unrevealedSafe++;
      }
    }
    if (hitMine) {
      for (const row of board) {
        for (const cell of row) {
          if (cell.mine) cell.revealed = true;
        }
      }
      if (!reportedRef.current) {
        reportedRef.current = true;
        playRecreSfx('lose', soundEnabled);
        onOutcome({ won: false });
      }
      return 'lost';
    }
    if (unrevealedSafe === 0) {
      for (const row of board) {
        for (const cell of row) {
          if (cell.mine) cell.flagged = true;
        }
      }
      if (!reportedRef.current) {
        reportedRef.current = true;
        playRecreSfx('win', soundEnabled);
        onOutcome({ won: true, timeSec: Math.max(1, elapsedSec) });
      }
      return 'won';
    }
    return 'playing';
  };

  const toggleFlag = (r: number, c: number) => {
    if (state.status !== 'playing') return;
    const cell = state.cells[r][c];
    if (cell.revealed) return;
    const next = state.cells.map((row) => row.map((item) => ({ ...item })));
    next[r][c].flagged = !next[r][c].flagged;
    setState((prev) => ({ ...prev, cells: next }));
    playRecreSfx('flag', soundEnabled);
  };

  const handleCellClick = (r: number, c: number) => {
    if (state.status !== 'playing') return;
    if (flagMode) {
      toggleFlag(r, c);
      return;
    }

    const cfg = DIFF_CONFIG[state.diff];
    let next = state.cells.map((row) => row.map((item) => ({ ...item })));
    let started = state.started;

    if (!started) {
      next = populateMines(next, cfg.mines, r, c);
      started = true;
    }

    const target = next[r][c];
    if (target.flagged) return;

    // Chord reveal if clicking an already revealed satisfied number
    if (target.revealed && target.adjacent > 0) {
      let adjFlags = 0;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < cfg.rows && nc >= 0 && nc < cfg.cols && next[nr][nc].flagged) {
            adjFlags++;
          }
        }
      }
      if (adjFlags === target.adjacent) {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            const nr = r + dr;
            const nc = c + dc;
            if (
              nr >= 0 &&
              nr < cfg.rows &&
              nc >= 0 &&
              nc < cfg.cols &&
              !next[nr][nc].revealed &&
              !next[nr][nc].flagged
            ) {
              floodReveal(next, nr, nc);
            }
          }
        }
      } else {
        return;
      }
    } else {
      floodReveal(next, r, c);
    }

    const nextStatus = evaluateStatus(next, state.elapsedSec);
    if (nextStatus === 'playing') playRecreSfx('tap', soundEnabled);
    setState((prev) => ({ ...prev, cells: next, started, status: nextStatus }));
  };

  const cfg = DIFF_CONFIG[state.diff];
  const flagsUsed = state.cells.flat().filter((c) => c.flagged).length;
  const minesLeft = cfg.mines - flagsUsed;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs font-mono-tabular">
          <span className="text-[var(--sk-muted)]">
            Mines restantes : <strong className="text-[var(--sk-ink)]">{minesLeft}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Temps : <strong className="text-[var(--sk-ink)]">{formatElapsed(state.elapsedSec)}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            {(['easy', 'medium', 'hard'] as MineDiff[]).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => handleRestart(d)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                  state.diff === d
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                    : 'text-[var(--sk-muted)]'
                }`}
              >
                {DIFF_CONFIG[d].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setFlagMode((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border font-semibold cursor-pointer whitespace-nowrap ${
              flagMode
                ? 'border-red-500 bg-red-500/15 text-red-700 dark:text-red-300'
                : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)]'
            }`}
          >
            {flagMode ? <Flag className="w-3.5 h-3.5" /> : <Pickaxe className="w-3.5 h-3.5" />}
            <span>{flagMode ? 'Mode Drapeau' : 'Mode Creuser'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleRestart(state.diff)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rejouer</span>
          </button>
        </div>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-4 sm:p-6 flex flex-col items-center gap-4 overflow-x-auto ${theme.boardClass}`}
      >
        <div
          className="grid gap-1 p-2 rounded-xl bg-black/25 border border-white/10 select-none"
          style={{ gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))` }}
        >
          {state.cells.map((row, r) =>
            row.map((cell, c) => (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleCellClick(r, c)}
                onContextMenu={(e) => {
                  e.preventDefault();
                  toggleFlag(r, c);
                }}
                aria-label={`Case ${r + 1}, ${c + 1}`}
                className={`${
                  state.diff === 'hard'
                    ? 'w-7 h-7 text-xs'
                    : state.diff === 'medium'
                      ? 'w-8 h-8 text-xs'
                      : 'w-9 h-9 sm:w-10 sm:h-10 text-sm'
                } rounded-md font-bold font-mono-tabular flex items-center justify-center transition-colors cursor-pointer ${
                  cell.revealed
                    ? cell.mine
                      ? 'bg-red-600 text-white'
                      : 'bg-[#ECE7DD] text-slate-900 shadow-inner'
                    : 'bg-[#CBD2DC] hover:bg-[#DFE5EE] border-b-2 border-[#94A0B2] text-slate-800 active:translate-y-[1px]'
                }`}
              >
                {cell.revealed ? (
                  cell.mine ? (
                    <Bomb className="w-4 h-4" />
                  ) : cell.adjacent > 0 ? (
                    <span className={NUM_COLORS[cell.adjacent]}>{cell.adjacent}</span>
                  ) : null
                ) : cell.flagged ? (
                  <Flag className="w-3.5 h-3.5 text-red-600 fill-red-600" />
                ) : null}
              </button>
            )),
          )}
        </div>

        {state.status !== 'playing' && (
          <div className="px-4 py-3 rounded-xl bg-black/60 border border-white/15 text-white flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold">
              {state.status === 'won'
                ? `Bravo ! Grille déminée en ${formatElapsed(state.elapsedSec)}.`
                : 'Oups, une mine a explosé !'}
            </span>
            <button
              type="button"
              onClick={() => handleRestart(state.diff)}
              className="px-3.5 py-1.5 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-white font-semibold cursor-pointer"
            >
              Nouvelle grille
            </button>
          </div>
        )}
      </div>

      <p className="text-xs text-[var(--sk-muted)]">
        Clic droit (ou Mode Drapeau) pour marquer une mine. Cliquer sur un chiffre entouré du bon
        nombre de drapeaux révèle automatiquement les cases voisines.
      </p>
    </div>
  );
}
