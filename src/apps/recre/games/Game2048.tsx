import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, RotateCcw, Undo2 } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

type Direction = 'up' | 'down' | 'left' | 'right';

interface State2048 {
  size: 4 | 5;
  grid: number[][];
  score: number;
  won: boolean;
  keepPlaying: boolean;
  gameOver: boolean;
}

function emptyGrid(size: number): number[][] {
  return Array.from({ length: size }, () => Array(size).fill(0));
}

function addRandomTile(grid: number[][]): number[][] {
  const next = grid.map((r) => [...r]);
  const empty: Array<[number, number]> = [];
  for (let r = 0; r < next.length; r++) {
    for (let c = 0; c < next.length; c++) {
      if (next[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return next;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function createInitial2048(size: 4 | 5): State2048 {
  let g = emptyGrid(size);
  g = addRandomTile(g);
  g = addRandomTile(g);
  return { size, grid: g, score: 0, won: false, keepPlaying: false, gameOver: false };
}

function slideLine(line: number[]): { result: number[]; gained: number; merged: boolean } {
  const compact = line.filter((v) => v > 0);
  const out: number[] = [];
  let gained = 0;
  let merged = false;
  let i = 0;
  while (i < compact.length) {
    if (i + 1 < compact.length && compact[i] === compact[i + 1]) {
      const val = compact[i] * 2;
      out.push(val);
      gained += val;
      merged = true;
      i += 2;
    } else {
      out.push(compact[i]);
      i += 1;
    }
  }
  while (out.length < line.length) out.push(0);
  return { result: out, gained, merged };
}

function moveGrid(
  grid: number[][],
  dir: Direction,
): { next: number[][]; moved: boolean; gained: number; merged: boolean } {
  const n = grid.length;
  const next = emptyGrid(n);
  let moved = false;
  let totalGained = 0;
  let anyMerged = false;

  for (let i = 0; i < n; i++) {
    const line: number[] = [];
    for (let j = 0; j < n; j++) {
      if (dir === 'left') line.push(grid[i][j]);
      else if (dir === 'right') line.push(grid[i][n - 1 - j]);
      else if (dir === 'up') line.push(grid[j][i]);
      else line.push(grid[n - 1 - j][i]);
    }
    const { result, gained, merged } = slideLine(line);
    totalGained += gained;
    if (merged) anyMerged = true;

    for (let j = 0; j < n; j++) {
      const val = result[j];
      let r = i;
      let c = j;
      if (dir === 'right') c = n - 1 - j;
      else if (dir === 'up') {
        r = j;
        c = i;
      } else if (dir === 'down') {
        r = n - 1 - j;
        c = i;
      }
      next[r][c] = val;
      if (val !== grid[r][c]) moved = true;
    }
  }

  return { next, moved, gained: totalGained, merged: anyMerged };
}

function hasAnyMove(grid: number[][]): boolean {
  const n = grid.length;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (grid[r][c] === 0) return true;
      if (r + 1 < n && grid[r][c] === grid[r + 1][c]) return true;
      if (c + 1 < n && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

function getTileStyle(val: number): string {
  switch (val) {
    case 0:
      return 'bg-black/15 text-transparent';
    case 2:
      return 'bg-[#F4EFE6] text-[#2F2A24]';
    case 4:
      return 'bg-[#EDE0C8] text-[#2F2A24]';
    case 8:
      return 'bg-[#F2B179] text-white';
    case 16:
      return 'bg-[#F59563] text-white';
    case 32:
      return 'bg-[#F67C5F] text-white';
    case 64:
      return 'bg-[#E85B3C] text-white';
    case 128:
      return 'bg-[#EDCF72] text-[#2B2418]';
    case 256:
      return 'bg-[#EDCC61] text-[#2B2418]';
    case 512:
      return 'bg-[#E8B838] text-white';
    case 1024:
      return 'bg-[#D99B1E] text-white';
    case 2048:
      return 'bg-[#C96A2B] text-white ring-2 ring-amber-300';
    default:
      return 'bg-[#1F242D] text-amber-300';
  }
}

export function Game2048({ theme, soundEnabled, onOutcome }: RecreGameProps) {
  const [state, setState] = useState<State2048>(() => {
    const saved = loadSavedGame<State2048>('2048');
    return saved && saved.grid?.length >= 4 && !saved.gameOver ? saved : createInitial2048(4);
  });
  const [prevSnapshot, setPrevSnapshot] = useState<State2048 | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const reportedRef = useRef(false);

  useEffect(() => {
    if (!state.gameOver) {
      saveGameState('2048', state);
    } else {
      clearSavedGame('2048');
    }
  }, [state]);

  const handleMove = useCallback(
    (dir: Direction) => {
      setState((curr) => {
        if (curr.gameOver || (curr.won && !curr.keepPlaying)) return curr;
        const { next, moved, gained, merged } = moveGrid(curr.grid, dir);
        if (!moved) return curr;

        setPrevSnapshot(curr);
        const withNew = addRandomTile(next);
        const nextScore = curr.score + gained;
        const reached2048 = !curr.won && withNew.some((row) => row.some((v) => v >= 2048));
        const over = !hasAnyMove(withNew);

        if (reached2048) {
          playRecreSfx('win', soundEnabled);
          if (!reportedRef.current) {
            reportedRef.current = true;
            onOutcome({ won: true, score: nextScore });
          }
        } else if (over) {
          playRecreSfx('lose', soundEnabled);
          if (!reportedRef.current) {
            reportedRef.current = true;
            onOutcome({ won: curr.won, score: nextScore });
          }
        } else {
          playRecreSfx(merged ? 'merge' : 'slide', soundEnabled);
        }

        return {
          ...curr,
          grid: withNew,
          score: nextScore,
          won: curr.won || reached2048,
          gameOver: over,
        };
      });
    },
    [soundEnabled, onOutcome],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        handleMove('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        handleMove('right');
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        handleMove('up');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        handleMove('down');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleMove]);

  const handleRestart = (size: 4 | 5 = state.size) => {
    clearSavedGame('2048');
    reportedRef.current = false;
    setPrevSnapshot(null);
    setState(createInitial2048(size));
    playRecreSfx('tap', soundEnabled);
  };

  const handleUndo = () => {
    if (!prevSnapshot) return;
    setState(prevSnapshot);
    setPrevSnapshot(null);
    playRecreSfx('tap', soundEnabled);
  };

  const maxTile = Math.max(...state.grid.flat());

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs font-mono-tabular">
          <span className="text-[var(--sk-muted)]">
            Score : <strong className="text-[var(--sk-ink)] text-sm">{state.score}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Plus haute tuile : <strong className="text-[var(--sk-ink)]">{maxTile}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            {([4, 5] as const).map((sz) => (
              <button
                key={sz}
                type="button"
                onClick={() => handleRestart(sz)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                  state.size === sz
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                    : 'text-[var(--sk-muted)]'
                }`}
              >
                {sz === 4 ? '4×4 Classique' : '5×5 Détente'}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={!prevSnapshot}
            onClick={handleUndo}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Annuler</span>
          </button>

          <button
            type="button"
            onClick={() => handleRestart(state.size)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rejouer</span>
          </button>
        </div>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-5 sm:p-7 flex flex-col items-center gap-5 ${theme.boardClass}`}
      >
        <div
          onTouchStart={(e) => {
            const t = e.touches[0];
            touchStartRef.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            if (!touchStartRef.current) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - touchStartRef.current.x;
            const dy = t.clientY - touchStartRef.current.y;
            touchStartRef.current = null;
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? 'right' : 'left');
            else handleMove(dy > 0 ? 'down' : 'up');
          }}
          className="relative w-full max-w-[430px] aspect-square p-2.5 sm:p-3 rounded-2xl bg-black/25 border border-white/10 touch-none select-none"
        >
          <div
            className="grid gap-2 sm:gap-2.5 w-full h-full"
            style={{ gridTemplateColumns: `repeat(${state.size}, minmax(0, 1fr))` }}
          >
            {state.grid.flatMap((row, r) =>
              row.map((val, c) => (
                <div
                  key={`${r}-${c}`}
                  className={`rounded-xl flex items-center justify-center font-bold font-mono-tabular transition-all duration-100 shadow-sm ${getTileStyle(
                    val,
                  )} ${
                    state.size === 5
                      ? val >= 1024
                        ? 'text-base sm:text-lg'
                        : 'text-lg sm:text-2xl'
                      : val >= 1024
                        ? 'text-xl sm:text-2xl'
                        : 'text-2xl sm:text-3xl'
                  }`}
                >
                  {val > 0 ? val : ''}
                </div>
              )),
            )}
          </div>

          {state.won && !state.keepPlaying && (
            <div className="absolute inset-0 rounded-2xl bg-black/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
              <p className="text-xl font-bold">Bravo, vous avez atteint 2048 !</p>
              <p className="text-xs text-white/80 font-mono-tabular">Score actuel : {state.score}</p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setState((s) => ({ ...s, keepPlaying: true }))}
                  className="px-4 py-2 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-xs font-semibold cursor-pointer"
                >
                  Continuer la partie
                </button>
                <button
                  type="button"
                  onClick={() => handleRestart(state.size)}
                  className="px-4 py-2 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
                >
                  Nouvelle partie
                </button>
              </div>
            </div>
          )}

          {state.gameOver && (
            <div className="absolute inset-0 rounded-2xl bg-black/75 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-6 text-center text-white">
              <p className="text-lg font-bold">Plus aucun mouvement possible</p>
              <p className="text-xs text-white/80 font-mono-tabular">
                Score final : {state.score} · Tuile max : {maxTile}
              </p>
              <button
                type="button"
                onClick={() => handleRestart(state.size)}
                className="px-4 py-2 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-xs font-semibold cursor-pointer"
              >
                Rejouer
              </button>
            </div>
          )}
        </div>

        {/* Crisp Directional Pad for mouse/touch convenience */}
        <div className="grid grid-cols-3 gap-1.5 w-36">
          <div />
          <button
            type="button"
            aria-label="Haut"
            onClick={() => handleMove('up')}
            className="h-10 rounded-lg bg-black/25 hover:bg-black/35 border border-white/15 text-white flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div />
          <button
            type="button"
            aria-label="Gauche"
            onClick={() => handleMove('left')}
            className="h-10 rounded-lg bg-black/25 hover:bg-black/35 border border-white/15 text-white flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Bas"
            onClick={() => handleMove('down')}
            className="h-10 rounded-lg bg-black/25 hover:bg-black/35 border border-white/15 text-white flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Droite"
            onClick={() => handleMove('right')}
            className="h-10 rounded-lg bg-black/25 hover:bg-black/35 border border-white/15 text-white flex items-center justify-center cursor-pointer active:scale-95"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <p className="text-xs text-[var(--sk-muted)]">
        Utilisez les flèches du clavier, les touches WASD ou glissez sur la grille.
      </p>
    </div>
  );
}
