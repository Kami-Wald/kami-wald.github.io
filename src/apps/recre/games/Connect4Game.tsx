import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Undo2 } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

type ConnectMode = 'ai-easy' | 'ai-medium' | 'ai-hard' | '2p';
type CellVal = 0 | 1 | 2;

const ROWS = 6;
const COLS = 7;

interface Connect4State {
  mode: ConnectMode;
  board: CellVal[][];
  turn: 1 | 2;
  winner: 0 | 1 | 2 | 'draw';
  winCells: Array<[number, number]>;
  lastMove: [number, number] | null;
  matchScore: { p1: number; p2: number };
}

function createBoard(): CellVal[][] {
  return Array.from({ length: ROWS }, () => Array(COLS).fill(0) as CellVal[]);
}

function createInitial(
  mode: ConnectMode,
  matchScore = { p1: 0, p2: 0 },
): Connect4State {
  return {
    mode,
    board: createBoard(),
    turn: 1,
    winner: 0,
    winCells: [],
    lastMove: null,
    matchScore,
  };
}

function dropRow(board: CellVal[][], col: number): number {
  for (let r = ROWS - 1; r >= 0; r--) {
    if (board[r][col] === 0) return r;
  }
  return -1;
}

function findWinner(board: CellVal[][]): { winner: 0 | 1 | 2; cells: Array<[number, number]> } {
  const dirs = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
  ];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const p = board[r][c];
      if (p === 0) continue;
      for (const [dr, dc] of dirs) {
        const cells: Array<[number, number]> = [[r, c]];
        for (let k = 1; k < 4; k++) {
          const nr = r + dr * k;
          const nc = c + dc * k;
          if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS && board[nr][nc] === p) {
            cells.push([nr, nc]);
          }
        }
        if (cells.length === 4) return { winner: p, cells };
      }
    }
  }
  return { winner: 0, cells: [] };
}

function isBoardFull(board: CellVal[][]): boolean {
  return board[0].every((v) => v !== 0);
}

function scoreWindow(window: CellVal[], ai: CellVal, opp: CellVal): number {
  let aiCount = 0;
  let oppCount = 0;
  let emptyCount = 0;
  for (const v of window) {
    if (v === ai) aiCount++;
    else if (v === opp) oppCount++;
    else emptyCount++;
  }
  if (aiCount === 4) return 10000;
  if (aiCount === 3 && emptyCount === 1) return 14;
  if (aiCount === 2 && emptyCount === 2) return 3;
  if (oppCount === 3 && emptyCount === 1) return -18;
  if (oppCount === 2 && emptyCount === 2) return -2;
  return 0;
}

function evaluateBoard(board: CellVal[][], ai: CellVal): number {
  const opp: CellVal = ai === 1 ? 2 : 1;
  let score = 0;
  const centerCol = Math.floor(COLS / 2);
  for (let r = 0; r < ROWS; r++) {
    if (board[r][centerCol] === ai) score += 4;
  }
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow([board[r][c], board[r][c + 1], board[r][c + 2], board[r][c + 3]], ai, opp);
    }
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r <= ROWS - 4; r++) {
      score += scoreWindow([board[r][c], board[r + 1][c], board[r + 2][c], board[r + 3][c]], ai, opp);
    }
  }
  for (let r = 0; r <= ROWS - 4; r++) {
    for (let c = 0; c <= COLS - 4; c++) {
      score += scoreWindow(
        [board[r][c], board[r + 1][c + 1], board[r + 2][c + 2], board[r + 3][c + 3]],
        ai,
        opp,
      );
      score += scoreWindow(
        [board[r + 3][c], board[r + 2][c + 1], board[r + 1][c + 2], board[r][c + 3]],
        ai,
        opp,
      );
    }
  }
  return score;
}

function minimax(
  board: CellVal[][],
  depth: number,
  alpha: number,
  beta: number,
  maximizing: boolean,
): { col: number; score: number } {
  const validCols = [3, 2, 4, 1, 5, 0, 6].filter((c) => dropRow(board, c) >= 0);
  const { winner } = findWinner(board);
  if (winner === 2) return { col: -1, score: 100000 + depth };
  if (winner === 1) return { col: -1, score: -100000 - depth };
  if (validCols.length === 0) return { col: -1, score: 0 };
  if (depth === 0) return { col: -1, score: evaluateBoard(board, 2) };

  let bestCol = validCols[0];
  if (maximizing) {
    let bestScore = -Infinity;
    for (const c of validCols) {
      const r = dropRow(board, c);
      board[r][c] = 2;
      const val = minimax(board, depth - 1, alpha, beta, false).score;
      board[r][c] = 0;
      if (val > bestScore) {
        bestScore = val;
        bestCol = c;
      }
      alpha = Math.max(alpha, bestScore);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  } else {
    let bestScore = Infinity;
    for (const c of validCols) {
      const r = dropRow(board, c);
      board[r][c] = 1;
      const val = minimax(board, depth - 1, alpha, beta, true).score;
      board[r][c] = 0;
      if (val < bestScore) {
        bestScore = val;
        bestCol = c;
      }
      beta = Math.min(beta, bestScore);
      if (alpha >= beta) break;
    }
    return { col: bestCol, score: bestScore };
  }
}

function pickAiColumn(board: CellVal[][], mode: ConnectMode): number {
  const valid = [0, 1, 2, 3, 4, 5, 6].filter((c) => dropRow(board, c) >= 0);
  if (valid.length === 0) return -1;
  const copy = board.map((r) => [...r]) as CellVal[][];
  if (mode === 'ai-easy') {
    if (Math.random() < 0.45) return valid[Math.floor(Math.random() * valid.length)];
    return minimax(copy, 2, -Infinity, Infinity, true).col;
  }
  const depth = mode === 'ai-hard' ? 5 : 3;
  return minimax(copy, depth, -Infinity, Infinity, true).col;
}

const MODE_LABELS: Record<ConnectMode, string> = {
  'ai-easy': 'Ordi · Détente',
  'ai-medium': 'Ordi · Malin',
  'ai-hard': 'Ordi · Stratège',
  '2p': '2 Joueurs',
};

function EngravedToken({ player, highlight, falling }: { player: 1 | 2; highlight?: boolean; falling?: boolean }) {
  const outer = player === 1 ? '#DC2626' : '#EAB308';
  const rim = player === 1 ? '#991B1B' : '#A16207';
  const inner = player === 1 ? '#EF4444' : '#FACC15';
  const gloss = player === 1 ? '#FCA5A5' : '#FEF08A';

  return (
    <svg
      viewBox="0 0 60 60"
      className={`w-full h-full transition-transform duration-300 ${
        highlight ? 'scale-105 drop-shadow-[0_0_10px_rgba(255,255,255,0.85)]' : ''
      } ${falling ? 'animate-[bounce_0.28s_ease-out_1]' : ''}`}
    >
      <circle cx="30" cy="30" r="28" fill={rim} />
      <circle cx="30" cy="29" r="26" fill={outer} />
      {/* Recessed inner milled disc */}
      <circle cx="30" cy="30" r="20" fill={inner} stroke={rim} strokeWidth="2.2" />
      <circle cx="30" cy="30" r="15" fill="none" stroke={gloss} strokeOpacity="0.45" strokeWidth="1.2" />
      {/* Subtle top-left specular gleam */}
      <path d="M16 19 A18 18 0 0 1 36 12" fill="none" stroke={gloss} strokeOpacity="0.6" strokeWidth="2.4" strokeLinecap="round" />
      {highlight && <circle cx="30" cy="30" r="27" fill="none" stroke="#FFFFFF" strokeWidth="3" />}
    </svg>
  );
}

export function Connect4Game({ theme, soundEnabled, onOutcome }: RecreGameProps) {
  const [state, setState] = useState<Connect4State>(() => {
    const saved = loadSavedGame<Connect4State>('connect4');
    return saved && saved.board?.length === ROWS && saved.winner === 0
      ? { ...saved, matchScore: saved.matchScore ?? { p1: 0, p2: 0 }, lastMove: saved.lastMove ?? null }
      : createInitial('ai-medium');
  });
  const [hoverCol, setHoverCol] = useState<number | null>(null);
  const [aiThinking, setAiThinking] = useState(false);
  const [history, setHistory] = useState<Connect4State[]>([]);
  const reportedRef = useRef(false);

  useEffect(() => {
    if (state.winner === 0) saveGameState('connect4', state);
    else clearSavedGame('connect4');
  }, [state]);

  const applyDrop = (col: number, current: Connect4State, recordUndo: boolean): Connect4State | null => {
    if (current.winner !== 0) return null;
    const r = dropRow(current.board, col);
    if (r < 0) return null;
    if (recordUndo) {
      setHistory((h) => [
        ...h.slice(-20),
        { ...current, board: current.board.map((row) => [...row]) as CellVal[][] },
      ]);
    }
    const nextBoard = current.board.map((row) => [...row]) as CellVal[][];
    nextBoard[r][col] = current.turn;
    const { winner, cells } = findWinner(nextBoard);
    const full = winner === 0 && isBoardFull(nextBoard);
    const nextWinner: Connect4State['winner'] = winner !== 0 ? winner : full ? 'draw' : 0;

    const nextMatchScore = {
      p1: current.matchScore.p1 + (nextWinner === 1 ? 1 : 0),
      p2: current.matchScore.p2 + (nextWinner === 2 ? 1 : 0),
    };

    if (nextWinner !== 0) {
      if (!reportedRef.current) {
        reportedRef.current = true;
        const playerWon = nextWinner === 1;
        playRecreSfx(playerWon ? 'win' : 'lose', soundEnabled);
        if (current.mode !== '2p') {
          onOutcome({ won: playerWon });
        }
      }
    } else {
      playRecreSfx('drop', soundEnabled);
    }

    return {
      ...current,
      board: nextBoard,
      turn: current.turn === 1 ? 2 : 1,
      winner: nextWinner,
      winCells: cells,
      lastMove: [r, col],
      matchScore: nextMatchScore,
    };
  };

  useEffect(() => {
    if (state.mode === '2p' || state.turn !== 2 || state.winner !== 0) return;
    setAiThinking(true);
    const id = window.setTimeout(() => {
      const col = pickAiColumn(state.board, state.mode);
      if (col >= 0) {
        setState((curr) => applyDrop(col, curr, false) ?? curr);
      }
      setAiThinking(false);
    }, 460);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.turn, state.mode, state.winner]);

  const handleColClick = (col: number) => {
    if (aiThinking || state.winner !== 0) return;
    if (state.mode !== '2p' && state.turn !== 1) return;
    const next = applyDrop(col, state, true);
    if (next) setState(next);
  };

  const handleUndo = () => {
    if (aiThinking || history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    reportedRef.current = false;
    setState(prev);
    playRecreSfx('tap', soundEnabled);
  };

  const handleRestart = (mode: ConnectMode = state.mode, keepScore = false) => {
    clearSavedGame('connect4');
    reportedRef.current = false;
    setAiThinking(false);
    setHistory([]);
    setState(createInitial(mode, keepScore ? state.matchScore : { p1: 0, p2: 0 }));
    playRecreSfx('tap', soundEnabled);
  };

  const isWinCell = (r: number, c: number) =>
    state.winCells.some(([wr, wc]) => wr === r && wc === c);

  const p1Label = state.mode === '2p' ? 'Joueur 1' : 'Vous';
  const p2Label = state.mode === '2p' ? 'Joueur 2' : 'Ordi';

  const statusText =
    state.winner === 1
      ? state.mode === '2p'
        ? 'Victoire du Joueur 1 (Rouge) !'
        : 'Bravo, vous avez aligné 4 jetons !'
      : state.winner === 2
        ? state.mode === '2p'
          ? 'Victoire du Joueur 2 (Or) !'
          : 'L’ordinateur remporte cette manche.'
        : state.winner === 'draw'
          ? 'Match nul — plateau complet !'
          : aiThinking
            ? 'L’ordinateur réfléchit…'
            : state.turn === 1
              ? `${p1Label} · À vous de jouer`
              : `${p2Label} · À vous de jouer`;

  const previewRow = hoverCol !== null ? dropRow(state.board, hoverCol) : -1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2 font-semibold text-[var(--sk-ink)]">
            <span className="w-4 h-4 inline-block">
              <EngravedToken player={state.turn} />
            </span>
            <span>{statusText}</span>
          </div>
          <div className="flex items-center gap-2 font-mono-tabular text-[var(--sk-muted)]">
            <span>
              {p1Label} <strong className="text-[var(--sk-ink)]">{state.matchScore.p1}</strong>
            </span>
            <span>—</span>
            <span>
              <strong className="text-[var(--sk-ink)]">{state.matchScore.p2}</strong> {p2Label}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            {(['ai-easy', 'ai-medium', 'ai-hard', '2p'] as ConnectMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleRestart(m, false)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                  state.mode === m
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                    : 'text-[var(--sk-muted)]'
                }`}
              >
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>

          <button
            type="button"
            disabled={history.length === 0 || aiThinking}
            onClick={handleUndo}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Annuler</span>
          </button>

          <button
            type="button"
            onClick={() => handleRestart(state.mode, true)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rejouer</span>
          </button>
        </div>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-5 sm:p-7 flex flex-col items-center gap-2 ${theme.boardClass}`}
      >
        {/* Top Floating Drop-In Disc Rail */}
        <div className="grid grid-cols-7 gap-2 sm:gap-2.5 w-full max-w-[480px] px-4 h-11">
          {Array.from({ length: COLS }, (_, c) => (
            <button
              key={c}
              type="button"
              onMouseEnter={() => setHoverCol(c)}
              onMouseLeave={() => setHoverCol(null)}
              onClick={() => handleColClick(c)}
              aria-label={`Lâcher un jeton colonne ${c + 1}`}
              className="flex items-center justify-center cursor-pointer"
            >
              {hoverCol === c && state.winner === 0 && !aiThinking && dropRow(state.board, c) >= 0 && (
                <div className="w-9 h-9 sm:w-10 sm:h-10 drop-shadow-[0_6px_8px_rgba(0,0,0,0.45)]">
                  <EngravedToken player={state.turn} />
                </div>
              )}
            </button>
          ))}
        </div>

        {/* Sculpted Physical Connect-4 Vertical Cabinet with Side Pillars & Base Stand */}
        <div className="relative w-full max-w-[504px] flex flex-col items-center select-none">
          <div className="relative w-full flex items-stretch justify-center">
            {/* Left Cabinet Pillar */}
            <div className="w-3 sm:w-3.5 rounded-tl-xl bg-gradient-to-r from-[#172554] via-[#1E40AF] to-[#1D4ED8] border-y border-l border-[#3B82F6]/30 shadow-lg" />

            {/* Molded Blue Vertical Board */}
            <div className="flex-1 bg-gradient-to-b from-[#2563EB] via-[#1D4ED8] to-[#1E3A8A] p-2.5 sm:p-3.5 border-y-2 border-[#60A5FA]/35 shadow-[inset_0_2px_6px_rgba(255,255,255,0.22),0_18px_32px_rgba(0,0,0,0.48)]">
              <div className="grid grid-cols-7 gap-2 sm:gap-2.5">
                {state.board.map((row, r) =>
                  row.map((val, c) => {
                    const highlight = isWinCell(r, c);
                    const isLast = state.lastMove?.[0] === r && state.lastMove?.[1] === c;
                    const isDropTarget =
                      hoverCol === c &&
                      previewRow === r &&
                      val === 0 &&
                      state.winner === 0 &&
                      !aiThinking;

                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onMouseEnter={() => setHoverCol(c)}
                        onMouseLeave={() => setHoverCol(null)}
                        onClick={() => handleColClick(c)}
                        aria-label={`Colonne ${c + 1}, ligne ${r + 1}`}
                        className={`relative aspect-square rounded-full p-0.5 cursor-pointer transition-colors ${
                          hoverCol === c && state.winner === 0
                            ? 'bg-[#0B1120]/70 ring-2 ring-[#93C5FD]/40'
                            : 'bg-[#0B1120]/82'
                        } shadow-[inset_0_4px_9px_rgba(0,0,0,0.75),0_1px_0_rgba(255,255,255,0.25)]`}
                      >
                        {val !== 0 ? (
                          <EngravedToken player={val} highlight={highlight} falling={isLast} />
                        ) : isDropTarget ? (
                          <div
                            className={`w-full h-full rounded-full border-2 border-dashed ${
                              state.turn === 1
                                ? 'border-red-400/75 bg-red-500/20'
                                : 'border-amber-300/75 bg-amber-400/20'
                            }`}
                          />
                        ) : null}
                      </button>
                    );
                  }),
                )}
              </div>
            </div>

            {/* Right Cabinet Pillar */}
            <div className="w-3 sm:w-3.5 rounded-tr-xl bg-gradient-to-l from-[#172554] via-[#1E40AF] to-[#1D4ED8] border-y border-r border-[#3B82F6]/30 shadow-lg" />
          </div>

          {/* Tabletop Stand Feet */}
          <div className="w-[104%] h-4 rounded-b-xl bg-gradient-to-b from-[#1E3A8A] to-[#0F1E4A] border-t border-white/15 shadow-[0_12px_20px_rgba(0,0,0,0.5)] flex items-center justify-between px-6">
            <span className="w-10 h-1 rounded-full bg-white/15" />
            <span className="w-16 h-1 rounded-full bg-white/15" />
            <span className="w-10 h-1 rounded-full bg-white/15" />
          </div>
        </div>

        {state.winner !== 0 && (
          <div className="mt-3 px-4 py-3 rounded-xl bg-black/60 border border-white/20 text-white flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold">{statusText}</span>
            <button
              type="button"
              onClick={() => handleRestart(state.mode, true)}
              className="px-3.5 py-1.5 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-white font-semibold cursor-pointer"
            >
              Manche suivante
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
