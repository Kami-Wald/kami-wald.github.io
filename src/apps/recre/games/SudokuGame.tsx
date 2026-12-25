import { useEffect, useRef, useState } from 'react';
import { Eraser, Lightbulb, Pencil, RotateCcw, Undo2 } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, formatElapsed, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

type SudokuDiff = 'easy' | 'medium' | 'hard' | 'expert';

const SUDOKU_CLUES: Record<SudokuDiff, { label: string; clues: number }> = {
  easy: { label: 'Facile', clues: 42 },
  medium: { label: 'Moyen', clues: 34 },
  hard: { label: 'Difficile', clues: 28 },
  expert: { label: 'Expert', clues: 24 },
};

interface SudokuState {
  diff: SudokuDiff;
  solution: number[][];
  fixed: boolean[][];
  values: number[][];
  notes: number[][][];
  elapsedSec: number;
  hintsUsed: number;
  won: boolean;
}

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function generateSolvedGrid(): number[][] {
  // Base valid Latin-box Sudoku pattern permuted cleanly across digits, rows/bands, cols/stacks
  const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const bandOrder = shuffle([0, 1, 2]);
  const stackOrder = shuffle([0, 1, 2]);
  const rowOrder = bandOrder.flatMap((b) => shuffle([0, 1, 2]).map((r) => b * 3 + r));
  const colOrder = stackOrder.flatMap((s) => shuffle([0, 1, 2]).map((c) => s * 3 + c));

  const grid: number[][] = Array.from({ length: 9 }, (_, r) =>
    Array.from({ length: 9 }, (_, c) => {
      const rr = rowOrder[r];
      const cc = colOrder[c];
      const idx = (rr * 3 + Math.floor(rr / 3) + cc) % 9;
      return digits[idx];
    }),
  );
  return grid;
}

function createSudoku(diff: SudokuDiff): SudokuState {
  const solution = generateSolvedGrid();
  const targetClues = SUDOKU_CLUES[diff].clues;
  const coords = shuffle(
    Array.from({ length: 81 }, (_, i) => [Math.floor(i / 9), i % 9] as [number, number]),
  );
  const fixed: boolean[][] = Array.from({ length: 9 }, () => Array(9).fill(false));
  const values: number[][] = Array.from({ length: 9 }, () => Array(9).fill(0));
  const notes: number[][][] = Array.from({ length: 9 }, () =>
    Array.from({ length: 9 }, () => []),
  );

  for (let i = 0; i < targetClues; i++) {
    const [r, c] = coords[i];
    fixed[r][c] = true;
    values[r][c] = solution[r][c];
  }

  return {
    diff,
    solution,
    fixed,
    values,
    notes,
    elapsedSec: 0,
    hintsUsed: 0,
    won: false,
  };
}

function hasConflict(values: number[][], r: number, c: number): boolean {
  const v = values[r][c];
  if (v === 0) return false;
  for (let i = 0; i < 9; i++) {
    if (i !== c && values[r][i] === v) return true;
    if (i !== r && values[i][c] === v) return true;
  }
  const br = Math.floor(r / 3) * 3;
  const bc = Math.floor(c / 3) * 3;
  for (let rr = br; rr < br + 3; rr++) {
    for (let cc = bc; cc < bc + 3; cc++) {
      if ((rr !== r || cc !== c) && values[rr][cc] === v) return true;
    }
  }
  return false;
}

function checkSolved(values: number[][]): boolean {
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      if (values[r][c] === 0 || hasConflict(values, r, c)) return false;
    }
  }
  return true;
}

export function SudokuGame({ theme, soundEnabled, onOutcome, onNotify }: RecreGameProps) {
  const [state, setState] = useState<SudokuState>(() => {
    const saved = loadSavedGame<SudokuState>('sudoku');
    return saved && saved.values?.length === 9 && !saved.won ? saved : createSudoku('easy');
  });
  const [selected, setSelected] = useState<[number, number] | null>([0, 0]);
  const [pencilMode, setPencilMode] = useState(false);
  const [history, setHistory] = useState<Array<{ values: number[][]; notes: number[][][] }>>([]);
  const reportedRef = useRef(state.won);

  useEffect(() => {
    if (!state.won) saveGameState('sudoku', state);
    else clearSavedGame('sudoku');
  }, [state]);

  useEffect(() => {
    if (state.won) return;
    const id = window.setInterval(() => {
      setState((prev) => (prev.won ? prev : { ...prev, elapsedSec: prev.elapsedSec + 1 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.won]);

  const applyDigit = (digit: number) => {
    if (!selected || state.won) return;
    const [r, c] = selected;
    if (state.fixed[r][c]) return;

    setHistory((h) => [
      ...h.slice(-30),
      {
        values: state.values.map((row) => [...row]),
        notes: state.notes.map((row) => row.map((cell) => [...cell])),
      },
    ]);

    const nextValues = state.values.map((row) => [...row]);
    const nextNotes = state.notes.map((row) => row.map((cell) => [...cell]));

    if (digit === 0) {
      nextValues[r][c] = 0;
      nextNotes[r][c] = [];
      playRecreSfx('tap', soundEnabled);
    } else if (pencilMode) {
      nextValues[r][c] = 0;
      const idx = nextNotes[r][c].indexOf(digit);
      if (idx >= 0) nextNotes[r][c].splice(idx, 1);
      else nextNotes[r][c] = [...nextNotes[r][c], digit].sort((a, b) => a - b);
      playRecreSfx('tap', soundEnabled);
    } else {
      nextValues[r][c] = nextValues[r][c] === digit ? 0 : digit;
      nextNotes[r][c] = [];
      // Automatically clean same digit from pencil notes in row, col, and 3x3 box
      if (nextValues[r][c] === digit) {
        const br = Math.floor(r / 3) * 3;
        const bc = Math.floor(c / 3) * 3;
        for (let i = 0; i < 9; i++) {
          nextNotes[r][i] = nextNotes[r][i].filter((n) => n !== digit);
          nextNotes[i][c] = nextNotes[i][c].filter((n) => n !== digit);
        }
        for (let rr = br; rr < br + 3; rr++) {
          for (let cc = bc; cc < bc + 3; cc++) {
            nextNotes[rr][cc] = nextNotes[rr][cc].filter((n) => n !== digit);
          }
        }
      }
      playRecreSfx('card', soundEnabled);
    }

    const won = checkSolved(nextValues);
    if (won && !reportedRef.current) {
      reportedRef.current = true;
      playRecreSfx('win', soundEnabled);
      onOutcome({ won: true, timeSec: Math.max(1, state.elapsedSec) });
    }
    setState((prev) => ({ ...prev, values: nextValues, notes: nextNotes, won }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key >= '1' && e.key <= '9') {
        e.preventDefault();
        applyDigit(Number(e.key));
      } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
        e.preventDefault();
        applyDigit(0);
      } else if (e.key === 'n' || e.key === 'N') {
        setPencilMode((v) => !v);
      } else if (selected) {
        const [r, c] = selected;
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setSelected([(r + 8) % 9, c]);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          setSelected([(r + 1) % 9, c]);
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          setSelected([r, (c + 8) % 9]);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          setSelected([r, (c + 1) % 9]);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const handleHint = () => {
    if (state.won) return;
    const empties: Array<[number, number]> = [];
    for (let r = 0; r < 9; r++) {
      for (let c = 0; c < 9; c++) {
        if (state.values[r][c] !== state.solution[r][c]) empties.push([r, c]);
      }
    }
    if (empties.length === 0) return;
    const target =
      selected && state.values[selected[0]][selected[1]] !== state.solution[selected[0]][selected[1]]
        ? selected
        : empties[Math.floor(Math.random() * empties.length)];
    const [r, c] = target;
    const nextValues = state.values.map((row) => [...row]);
    const nextNotes = state.notes.map((row) => row.map((cell) => [...cell]));
    nextValues[r][c] = state.solution[r][c];
    nextNotes[r][c] = [];
    setSelected([r, c]);
    const won = checkSolved(nextValues);
    if (won && !reportedRef.current) {
      reportedRef.current = true;
      playRecreSfx('win', soundEnabled);
      onOutcome({ won: true, timeSec: Math.max(1, state.elapsedSec) });
    } else {
      playRecreSfx('merge', soundEnabled);
    }
    setState((prev) => ({
      ...prev,
      values: nextValues,
      notes: nextNotes,
      hintsUsed: prev.hintsUsed + 1,
      won,
    }));
    onNotify(`Indice placé en ligne ${r + 1}, colonne ${c + 1}.`, 'info');
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const last = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setState((prev) => ({ ...prev, values: last.values, notes: last.notes }));
    playRecreSfx('tap', soundEnabled);
  };

  const handleRestart = (diff: SudokuDiff = state.diff) => {
    clearSavedGame('sudoku');
    reportedRef.current = false;
    setHistory([]);
    setState(createSudoku(diff));
    setSelected([0, 0]);
    playRecreSfx('tap', soundEnabled);
  };

  const selectedVal = selected ? state.values[selected[0]][selected[1]] : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-xs font-mono-tabular">
          <span className="text-[var(--sk-muted)]">
            Temps : <strong className="text-[var(--sk-ink)]">{formatElapsed(state.elapsedSec)}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Indices : <strong className="text-[var(--sk-ink)]">{state.hintsUsed}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            {(['easy', 'medium', 'hard', 'expert'] as SudokuDiff[]).map((d) => (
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
                {SUDOKU_CLUES[d].label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleRestart.bind(null, state.diff)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Nouvelle grille</span>
          </button>
        </div>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 ${theme.boardClass}`}
      >
        {/* 9×9 Sudoku Grid */}
        <div className="w-full max-w-[440px] aspect-square bg-[#FAF8F4] p-1.5 rounded-xl border-2 border-[#26231F] shadow-xl grid grid-cols-9 select-none">
          {state.values.map((row, r) =>
            row.map((val, c) => {
              const isSel = selected?.[0] === r && selected?.[1] === c;
              const isSameGroup =
                selected &&
                (selected[0] === r ||
                  selected[1] === c ||
                  (Math.floor(selected[0] / 3) === Math.floor(r / 3) &&
                    Math.floor(selected[1] / 3) === Math.floor(c / 3)));
              const isSameDigit = selectedVal > 0 && val === selectedVal && !isSel;
              const conflict = hasConflict(state.values, r, c);
              const isFixed = state.fixed[r][c];
              const cellNotes = state.notes[r][c];

              const borderRight =
                c === 2 || c === 5 ? 'border-r-2 border-r-[#26231F]' : 'border-r border-r-[#D6CFC2]';
              const borderBottom =
                r === 2 || r === 5 ? 'border-b-2 border-b-[#26231F]' : 'border-b border-b-[#D6CFC2]';

              return (
                <button
                  key={`${r}-${c}`}
                  type="button"
                  onClick={() => setSelected([r, c])}
                  className={`relative flex items-center justify-center font-mono-tabular cursor-pointer transition-colors ${borderRight} ${borderBottom} ${
                    isSel
                      ? 'bg-[#C96A2B]/25 ring-2 ring-inset ring-[#C96A2B]'
                      : conflict
                        ? 'bg-red-100'
                        : isSameDigit
                          ? 'bg-amber-200/75'
                          : isSameGroup
                            ? 'bg-[#EFE9DC]'
                            : 'bg-[#FAF8F4]'
                  }`}
                >
                  {val > 0 ? (
                    <span
                      className={`text-lg sm:text-xl ${
                        conflict
                          ? 'text-red-600 font-bold'
                          : isFixed
                            ? 'text-[#1F1D1A] font-bold'
                            : 'text-[#1D4ED8] font-semibold'
                      }`}
                    >
                      {val}
                    </span>
                  ) : cellNotes.length > 0 ? (
                    <div className="grid grid-cols-3 w-full h-full p-0.5 text-[9px] leading-none text-[#6B645A]">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => (
                        <span key={d} className="flex items-center justify-center">
                          {cellNotes.includes(d) ? d : ''}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </button>
              );
            }),
          )}
        </div>

        {/* Numpad & Controls */}
        <div className="w-full max-w-[260px] space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((d) => {
              const count = state.values.flat().filter((v) => v === d).length;
              return (
                <button
                  key={d}
                  type="button"
                  onClick={() => applyDigit(d)}
                  className={`h-12 rounded-xl border font-mono-tabular flex flex-col items-center justify-center cursor-pointer transition-all active:scale-95 ${
                    count >= 9
                      ? 'bg-black/15 border-white/10 opacity-45 text-white'
                      : 'bg-white text-[#1E1C19] border-slate-200 hover:bg-amber-50 shadow-sm'
                  }`}
                >
                  <span className="text-lg font-bold leading-none">{d}</span>
                  <span className="text-[9px] opacity-60 leading-none mt-0.5">{9 - count}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            <button
              type="button"
              onClick={() => setPencilMode((v) => !v)}
              className={`h-10 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                pencilMode
                  ? 'bg-[#C96A2B] border-[#C96A2B] text-white'
                  : 'bg-white/90 border-slate-200 text-[#1E1C19]'
              }`}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Brouillon</span>
            </button>
            <button
              type="button"
              onClick={() => applyDigit(0)}
              className="h-10 rounded-xl border border-slate-200 bg-white/90 text-[#1E1C19] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" />
              <span>Effacer</span>
            </button>
            <button
              type="button"
              disabled={history.length === 0}
              onClick={handleUndo}
              className="h-10 rounded-xl border border-slate-200 bg-white/90 text-[#1E1C19] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span>Annuler</span>
            </button>
            <button
              type="button"
              onClick={handleHint}
              className="h-10 rounded-xl border border-slate-200 bg-white/90 text-[#1E1C19] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Lightbulb className="w-3.5 h-3.5 text-amber-600" />
              <span>Indice</span>
            </button>
          </div>

          {state.won && (
            <div className="p-3.5 rounded-xl bg-black/60 border border-white/20 text-white space-y-2 text-xs">
              <p className="font-bold">Grille terminée !</p>
              <p className="text-white/80 font-mono-tabular">
                Temps : {formatElapsed(state.elapsedSec)} · Indices : {state.hintsUsed}
              </p>
              <button
                type="button"
                onClick={() => handleRestart(state.diff)}
                className="w-full py-2 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] font-semibold cursor-pointer"
              >
                Nouvelle grille
              </button>
            </div>
          )}
        </div>
      </div>

      <p className="text-xs text-[var(--sk-muted)]">
        Clavier compatible : flèches pour se déplacer, touches 1 à 9 pour saisir, N pour basculer
        le mode Brouillon.
      </p>
    </div>
  );
}
