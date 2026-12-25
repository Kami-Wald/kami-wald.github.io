import { useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, PaintBucket, RotateCcw, Shuffle, X } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

interface NonogramPuzzle {
  id: string;
  title: string;
  size: number;
  color: string;
  pattern: string[]; // '#' = filled, '.' = empty
}

const PUZZLES: NonogramPuzzle[] = [
  {
    id: 'heart',
    title: 'Cœur',
    size: 5,
    color: '#DC2626',
    pattern: ['.###.', '#####', '#####', '.###.', '..#..'],
  },
  {
    id: 'note',
    title: 'Note de musique',
    size: 5,
    color: '#7C3AED',
    pattern: ['..###', '..#..', '..#..', '###..', '###..'],
  },
  {
    id: 'cup',
    title: 'Tasse de café',
    size: 5,
    color: '#92400E',
    pattern: ['.###.', '####.', '#####', '####.', '.###.'],
  },
  {
    id: 'tree',
    title: 'Sapin',
    size: 5,
    color: '#15803D',
    pattern: ['..#..', '.###.', '#####', '..#..', '.###.'],
  },
  {
    id: 'star',
    title: 'Étoile',
    size: 7,
    color: '#D97706',
    pattern: [
      '...#...',
      '...#...',
      '#######',
      '.#####.',
      '..###..',
      '.##.##.',
      '#.....#',
    ],
  },
  {
    id: 'house',
    title: 'Maison',
    size: 7,
    color: '#B45309',
    pattern: [
      '...#...',
      '..###..',
      '.#####.',
      '#######',
      '.#...#.',
      '.#.#.#.',
      '.#####.',
    ],
  },
  {
    id: 'cat',
    title: 'Chat curieux',
    size: 8,
    color: '#334155',
    pattern: [
      '#.....#.',
      '##...##.',
      '#######.',
      '##.#.##.',
      '#######.',
      '.#####..',
      '..###..#',
      '.#####.#',
    ],
  },
  {
    id: 'boat',
    title: 'Voilier',
    size: 8,
    color: '#0369A1',
    pattern: [
      '...#....',
      '...##...',
      '...###..',
      '...####.',
      '...#....',
      '########',
      '.######.',
      '..####..',
    ],
  },
  {
    id: 'mushroom',
    title: 'Champignon',
    size: 8,
    color: '#DC2626',
    pattern: [
      '..####..',
      '.##..##.',
      '###..###',
      '########',
      '...##...',
      '...##...',
      '..####..',
      '..####..',
    ],
  },
  {
    id: 'butterfly',
    title: 'Papillon',
    size: 8,
    color: '#9333EA',
    pattern: [
      '#......#',
      '##.##.##',
      '########',
      '.######.',
      '..####..',
      '.######.',
      '##.##.##',
      '#......#',
    ],
  },
  {
    id: 'crown',
    title: 'Couronne',
    size: 8,
    color: '#CA8A04',
    pattern: [
      '........',
      '#..##..#',
      '##.##.##',
      '########',
      '########',
      '.######.',
      '.######.',
      '........',
    ],
  },
  {
    id: 'anchor',
    title: 'Ancre marine',
    size: 9,
    color: '#1D4ED8',
    pattern: [
      '...###...',
      '...#.#...',
      '...###...',
      '.#######.',
      '....#....',
      '#...#...#',
      '##..#..##',
      '.#######.',
      '...###...',
    ],
  },
];

type Mark = 0 | 1 | 2; // 0 empty, 1 filled, 2 cross

interface NonogramState {
  puzzle: NonogramPuzzle;
  board: Mark[][];
  won: boolean;
}

function getLineClues(bits: boolean[]): number[] {
  const out: number[] = [];
  let run = 0;
  for (const b of bits) {
    if (b) run++;
    else if (run > 0) {
      out.push(run);
      run = 0;
    }
  }
  if (run > 0) out.push(run);
  return out.length > 0 ? out : [0];
}

function arraysEqual(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function createForPuzzle(puzzle: NonogramPuzzle): NonogramState {
  return {
    puzzle,
    board: Array.from({ length: puzzle.size }, () => Array(puzzle.size).fill(0) as Mark[]),
    won: false,
  };
}

function generateRandomPuzzle(size = 7): NonogramPuzzle {
  const pattern: string[] = [];
  for (let r = 0; r < size; r++) {
    let row = '';
    for (let c = 0; c < size; c++) {
      row += Math.random() < 0.56 ? '#' : '.';
    }
    if (!row.includes('#')) row = '#' + row.slice(1);
    pattern.push(row);
  }
  return {
    id: `rnd-${Date.now()}`,
    title: `Grille mystère ${size}×${size}`,
    size,
    color: '#0F766E',
    pattern,
  };
}

export function NonogramGame({ theme, soundEnabled, onOutcome, onNotify }: RecreGameProps) {
  const [state, setState] = useState<NonogramState>(() => {
    const saved = loadSavedGame<NonogramState>('nonogram');
    return saved && saved.puzzle && saved.board?.length === saved.puzzle.size && !saved.won
      ? saved
      : createForPuzzle(PUZZLES[0]);
  });
  const [tool, setTool] = useState<'fill' | 'cross'>('fill');
  const draggingRef = useRef<Mark | null>(null);
  const reportedRef = useRef(state.won);

  useEffect(() => {
    if (!state.won) saveGameState('nonogram', state);
    else clearSavedGame('nonogram');
  }, [state]);

  useEffect(() => {
    const stop = () => {
      draggingRef.current = null;
    };
    window.addEventListener('pointerup', stop);
    return () => window.removeEventListener('pointerup', stop);
  }, []);

  const targetGrid = useMemo(
    () => state.puzzle.pattern.map((row) => row.split('').map((ch) => ch === '#')),
    [state.puzzle],
  );

  const rowClues = useMemo(() => targetGrid.map((row) => getLineClues(row)), [targetGrid]);
  const colClues = useMemo(
    () =>
      Array.from({ length: state.puzzle.size }, (_, c) =>
        getLineClues(targetGrid.map((row) => row[c])),
      ),
    [targetGrid, state.puzzle.size],
  );

  const checkSolved = (board: Mark[][]): boolean => {
    for (let r = 0; r < state.puzzle.size; r++) {
      const current = getLineClues(board[r].map((v) => v === 1));
      if (!arraysEqual(current, rowClues[r])) return false;
    }
    for (let c = 0; c < state.puzzle.size; c++) {
      const current = getLineClues(board.map((row) => row[c] === 1));
      if (!arraysEqual(current, colClues[c])) return false;
    }
    return true;
  };

  const paintCell = (r: number, c: number, mark: Mark) => {
    setState((curr) => {
      if (curr.won || curr.board[r][c] === mark) return curr;
      const nextBoard = curr.board.map((row) => [...row]) as Mark[][];
      nextBoard[r][c] = mark;
      const won = checkSolved(nextBoard);
      if (won && !reportedRef.current) {
        reportedRef.current = true;
        playRecreSfx('win', soundEnabled);
        onOutcome({ won: true });
      } else {
        playRecreSfx(mark === 1 ? 'tap' : 'flag', soundEnabled);
      }
      return { ...curr, board: nextBoard, won };
    });
  };

  const handleCellDown = (r: number, c: number, rightClick: boolean) => {
    if (state.won) return;
    const current = state.board[r][c];
    let nextMark: Mark;
    if (rightClick || tool === 'cross') {
      nextMark = current === 2 ? 0 : 2;
    } else {
      nextMark = current === 1 ? 0 : 1;
    }
    draggingRef.current = nextMark;
    paintCell(r, c, nextMark);
  };

  const handleHint = () => {
    if (state.won) return;
    const wrong: Array<[number, number]> = [];
    for (let r = 0; r < state.puzzle.size; r++) {
      for (let c = 0; c < state.puzzle.size; c++) {
        const shouldFill = targetGrid[r][c];
        const cur = state.board[r][c];
        if ((shouldFill && cur !== 1) || (!shouldFill && cur === 1)) {
          wrong.push([r, c]);
        }
      }
    }
    if (wrong.length === 0) return;
    const [r, c] = wrong[Math.floor(Math.random() * wrong.length)];
    paintCell(r, c, targetGrid[r][c] ? 1 : 2);
    onNotify(`Case révélée en ligne ${r + 1}, colonne ${c + 1}.`, 'info');
  };

  const selectPuzzle = (p: NonogramPuzzle) => {
    clearSavedGame('nonogram');
    reportedRef.current = false;
    setState(createForPuzzle(p));
    playRecreSfx('tap', soundEnabled);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            aria-label="Choisir un dessin Nonogram"
            value={PUZZLES.some((p) => p.id === state.puzzle.id) ? state.puzzle.id : 'custom'}
            onChange={(e) => {
              const found = PUZZLES.find((p) => p.id === e.target.value);
              if (found) selectPuzzle(found);
            }}
            className="h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] font-medium cursor-pointer"
          >
            {PUZZLES.map((p, idx) => (
              <option key={p.id} value={p.id}>
                {idx + 1}. {p.title} ({p.size}×{p.size})
              </option>
            ))}
            {!PUZZLES.some((p) => p.id === state.puzzle.id) && (
              <option value="custom">{state.puzzle.title}</option>
            )}
          </select>

          <button
            type="button"
            onClick={() => selectPuzzle(generateRandomPuzzle(7))}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Grille aléatoire</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            <button
              type="button"
              onClick={() => setTool('fill')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                tool === 'fill'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                  : 'text-[var(--sk-muted)]'
              }`}
            >
              <PaintBucket className="w-3.5 h-3.5" />
              <span>Remplir</span>
            </button>
            <button
              type="button"
              onClick={() => setTool('cross')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                tool === 'cross'
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                  : 'text-[var(--sk-muted)]'
              }`}
            >
              <X className="w-3.5 h-3.5" />
              <span>Croix (vide)</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleHint}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
            <span>Indice</span>
          </button>

          <button
            type="button"
            onClick={() => selectPuzzle(state.puzzle)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Effacer</span>
          </button>
        </div>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-5 sm:p-7 flex flex-col items-center gap-4 overflow-x-auto ${theme.boardClass}`}
      >
        <div className="bg-[#FAF8F4] p-4 sm:p-5 rounded-2xl border-2 border-[#2A2622] shadow-2xl select-none">
          <div className="inline-grid gap-1" style={{ gridTemplateColumns: `auto repeat(${state.puzzle.size}, minmax(0, 1fr))` }}>
            {/* Top-left empty corner */}
            <div />
            {/* Column Clues */}
            {colClues.map((clues, c) => {
              const cur = getLineClues(state.board.map((row) => row[c] === 1));
              const done = arraysEqual(cur, clues);
              return (
                <div
                  key={`col-${c}`}
                  className={`flex flex-col items-center justify-end pb-1.5 font-mono-tabular text-xs font-bold leading-tight ${
                    done ? 'text-emerald-600 opacity-50' : 'text-[#2B2723]'
                  }`}
                >
                  {clues.map((n, idx) => (
                    <span key={idx}>{n}</span>
                  ))}
                </div>
              );
            })}

            {/* Rows: Clue + Grid Cells */}
            {state.board.map((row, r) => {
              const cur = getLineClues(row.map((v) => v === 1));
              const done = arraysEqual(cur, rowClues[r]);
              return (
                <div key={`row-wrap-${r}`} className="contents">
                  <div
                    className={`flex items-center justify-end gap-1.5 pr-2.5 font-mono-tabular text-xs font-bold ${
                      done ? 'text-emerald-600 opacity-50' : 'text-[#2B2723]'
                    }`}
                  >
                    {rowClues[r].map((n, idx) => (
                      <span key={idx}>{n}</span>
                    ))}
                  </div>
                  {row.map((mark, c) => (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        handleCellDown(r, c, e.button === 2);
                      }}
                      onPointerEnter={() => {
                        if (draggingRef.current !== null) {
                          paintCell(r, c, draggingRef.current);
                        }
                      }}
                      onContextMenu={(e) => e.preventDefault()}
                      aria-label={`Ligne ${r + 1}, colonne ${c + 1}`}
                      style={
                        mark === 1
                          ? { backgroundColor: state.won ? state.puzzle.color : '#22262E' }
                          : undefined
                      }
                      className={`${
                        state.puzzle.size >= 8 ? 'w-8 h-8 sm:w-9 sm:h-9' : 'w-10 h-10 sm:w-11 sm:h-11'
                      } rounded-md border flex items-center justify-center transition-colors cursor-pointer ${
                        mark === 1
                          ? 'border-black/20'
                          : 'bg-white border-[#D6CFC2] hover:bg-amber-50'
                      }`}
                    >
                      {mark === 2 && !state.won && (
                        <X className="w-4 h-4 text-[#9B9488]" />
                      )}
                    </button>
                  ))}
                </div>
              );
            })}
          </div>
        </div>

        {state.won && (
          <div className="px-4 py-3 rounded-xl bg-black/60 border border-white/20 text-white flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold">Dessin révélé : {state.puzzle.title} !</span>
            <button
              type="button"
              onClick={() => {
                const idx = PUZZLES.findIndex((p) => p.id === state.puzzle.id);
                const next = PUZZLES[(idx + 1) % PUZZLES.length];
                selectPuzzle(next);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-white font-semibold cursor-pointer"
            >
              Dessin suivant
            </button>
          </div>
        )}
      </div>

      <p className="text-xs text-[var(--sk-muted)]">
        Les chiffres indiquent les blocs de cases consécutives à noircir. Clic gauche pour remplir
        (glisser accepté), clic droit ou mode Croix pour marquer les cases vides.
      </p>
    </div>
  );
}
