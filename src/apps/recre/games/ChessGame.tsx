import { useEffect, useMemo, useRef, useState } from 'react';
import { FlipVertical2, Lightbulb, RotateCcw, Undo2 } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

type Color = 'w' | 'b';
type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
type ChessMode = 'ai-easy' | 'ai-medium' | 'ai-hard' | '2p';

interface Piece {
  color: Color;
  type: PieceType;
}

interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

interface ChessMove {
  fromR: number;
  fromC: number;
  toR: number;
  toC: number;
  promotion?: PieceType;
  isEnPassant?: boolean;
  castle?: 'K' | 'Q';
}

interface Position {
  board: Array<Array<Piece | null>>;
  turn: Color;
  castling: CastlingRights;
  enPassant: [number, number] | null;
}

interface ChessState {
  mode: ChessMode;
  playerColor: Color;
  position: Position;
  lastMove: [number, number, number, number] | null;
  moveLog: string[];
  captured: { w: PieceType[]; b: PieceType[] };
  status: 'playing' | 'checkmate' | 'stalemate' | 'draw';
  winner: Color | null;
}

const PIECE_VALUES: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const FR_PIECE_LETTER: Record<PieceType, string> = {
  p: '',
  n: 'C',
  b: 'F',
  r: 'T',
  q: 'D',
  k: 'R',
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

// Center-control positional bonuses (from White's perspective, row 0 = rank 8)
const PAWN_PST = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [50, 50, 50, 50, 50, 50, 50, 50],
  [10, 10, 20, 30, 30, 20, 10, 10],
  [5, 5, 10, 26, 26, 10, 5, 5],
  [0, 0, 0, 22, 22, 0, 0, 0],
  [5, -5, -10, 0, 0, -10, -5, 5],
  [5, 10, 10, -20, -20, 10, 10, 5],
  [0, 0, 0, 0, 0, 0, 0, 0],
];

const KNIGHT_PST = [
  [-50, -40, -30, -30, -30, -30, -40, -50],
  [-40, -20, 0, 0, 0, 0, -20, -40],
  [-30, 0, 10, 15, 15, 10, 0, -30],
  [-30, 5, 15, 20, 20, 15, 5, -30],
  [-30, 0, 15, 20, 20, 15, 0, -30],
  [-30, 5, 10, 15, 15, 10, 5, -30],
  [-40, -20, 0, 5, 5, 0, -20, -40],
  [-50, -40, -30, -30, -30, -30, -40, -50],
];

const BISHOP_PST = [
  [-20, -10, -10, -10, -10, -10, -10, -20],
  [-10, 0, 0, 0, 0, 0, 0, -10],
  [-10, 0, 6, 10, 10, 6, 0, -10],
  [-10, 5, 5, 10, 10, 5, 5, -10],
  [-10, 0, 10, 10, 10, 10, 0, -10],
  [-10, 10, 10, 10, 10, 10, 10, -10],
  [-10, 5, 0, 0, 0, 0, 5, -10],
  [-20, -10, -10, -10, -10, -10, -10, -20],
];

function createStartingPosition(): Position {
  const back: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: Array<Array<Piece | null>> = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', type: back[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: back[c] };
  }
  return {
    board,
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
  };
}

function createInitialState(mode: ChessMode, playerColor: Color = 'w'): ChessState {
  return {
    mode,
    playerColor,
    position: createStartingPosition(),
    lastMove: null,
    moveLog: [],
    captured: { w: [], b: [] },
    status: 'playing',
    winner: null,
  };
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function opponent(c: Color): Color {
  return c === 'w' ? 'b' : 'w';
}

function isSquareAttacked(
  board: Array<Array<Piece | null>>,
  targetR: number,
  targetC: number,
  byColor: Color,
): boolean {
  // Pawn attacks
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = targetR + pawnDir;
    const pc = targetC + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.type === 'p') return true;
    }
  }
  // Knight attacks
  const kJumps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of kJumps) {
    const nr = targetR + dr;
    const nc = targetC + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.type === 'n') return true;
    }
  }
  // King adjacency
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = targetR + dr;
      const nc = targetC + dc;
      if (inBounds(nr, nc)) {
        const p = board[nr][nc];
        if (p && p.color === byColor && p.type === 'k') return true;
      }
    }
  }
  // Straight rays (Rook / Queen)
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'r' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  // Diagonal rays (Bishop / Queen)
  for (const [dr, dc] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
    let nr = targetR + dr;
    let nc = targetC + dc;
    while (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p) {
        if (p.color === byColor && (p.type === 'b' || p.type === 'q')) return true;
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
  return false;
}

function findKing(board: Array<Array<Piece | null>>, color: Color): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.type === 'k') return [r, c];
    }
  }
  return null;
}

function isInCheck(board: Array<Array<Piece | null>>, color: Color): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king[0], king[1], opponent(color));
}

function applyMoveToPosition(pos: Position, m: ChessMove): { next: Position; captured: Piece | null } {
  const board = pos.board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
  const piece = board[m.fromR][m.fromC]!;
  let captured = board[m.toR][m.toC];

  board[m.fromR][m.fromC] = null;

  // En passant capture
  if (m.isEnPassant) {
    const capR = piece.color === 'w' ? m.toR + 1 : m.toR - 1;
    captured = board[capR][m.toC];
    board[capR][m.toC] = null;
  }

  // Place moving piece (or promoted type)
  board[m.toR][m.toC] = {
    color: piece.color,
    type: m.promotion ?? piece.type,
  };

  // Castling rook shift
  if (m.castle) {
    const row = piece.color === 'w' ? 7 : 0;
    if (m.castle === 'K') {
      board[row][5] = board[row][7];
      board[row][7] = null;
    } else {
      board[row][3] = board[row][0];
      board[row][0] = null;
    }
  }

  // Update castling rights
  const castling = { ...pos.castling };
  if (piece.type === 'k') {
    if (piece.color === 'w') {
      castling.wK = false;
      castling.wQ = false;
    } else {
      castling.bK = false;
      castling.bQ = false;
    }
  }
  if (m.fromR === 7 && m.fromC === 0) castling.wQ = false;
  if (m.fromR === 7 && m.fromC === 7) castling.wK = false;
  if (m.fromR === 0 && m.fromC === 0) castling.bQ = false;
  if (m.fromR === 0 && m.fromC === 7) castling.bK = false;
  if (m.toR === 7 && m.toC === 0) castling.wQ = false;
  if (m.toR === 7 && m.toC === 7) castling.wK = false;
  if (m.toR === 0 && m.toC === 0) castling.bQ = false;
  if (m.toR === 0 && m.toC === 7) castling.bK = false;

  // En passant square if pawn moved 2 ranks
  let enPassant: [number, number] | null = null;
  if (piece.type === 'p' && Math.abs(m.toR - m.fromR) === 2) {
    enPassant = [(m.fromR + m.toR) / 2, m.fromC];
  }

  return {
    next: {
      board,
      turn: opponent(pos.turn),
      castling,
      enPassant,
    },
    captured,
  };
}

function generateLegalMoves(pos: Position): ChessMove[] {
  const { board, turn, castling, enPassant } = pos;
  const pseudo: ChessMove[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== turn) continue;

      if (p.type === 'p') {
        const dir = turn === 'w' ? -1 : 1;
        const startRow = turn === 'w' ? 6 : 1;
        const promoRow = turn === 'w' ? 0 : 7;

        const r1 = r + dir;
        if (inBounds(r1, c) && !board[r1][c]) {
          if (r1 === promoRow) {
            pseudo.push({ fromR: r, fromC: c, toR: r1, toC: c, promotion: 'q' });
          } else {
            pseudo.push({ fromR: r, fromC: c, toR: r1, toC: c });
            const r2 = r + dir * 2;
            if (r === startRow && !board[r2][c]) {
              pseudo.push({ fromR: r, fromC: c, toR: r2, toC: c });
            }
          }
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (!inBounds(r1, nc)) continue;
          const target = board[r1][nc];
          if (target && target.color !== turn) {
            pseudo.push({
              fromR: r,
              fromC: c,
              toR: r1,
              toC: nc,
              promotion: r1 === promoRow ? 'q' : undefined,
            });
          } else if (enPassant && enPassant[0] === r1 && enPassant[1] === nc) {
            pseudo.push({ fromR: r, fromC: c, toR: r1, toC: nc, isEnPassant: true });
          }
        }
      } else if (p.type === 'n') {
        for (const [dr, dc] of [
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2], [1, 2], [2, -1], [2, 1],
        ]) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = board[nr][nc];
          if (!target || target.color !== turn) {
            pseudo.push({ fromR: r, fromC: c, toR: nr, toC: nc });
          }
        }
      } else if (p.type === 'b' || p.type === 'r' || p.type === 'q') {
        const dirs =
          p.type === 'b'
            ? [[-1, -1], [-1, 1], [1, -1], [1, 1]]
            : p.type === 'r'
              ? [[-1, 0], [1, 0], [0, -1], [0, 1]]
              : [[-1, -1], [-1, 1], [1, -1], [1, 1], [-1, 0], [1, 0], [0, -1], [0, 1]];
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (inBounds(nr, nc)) {
            const target = board[nr][nc];
            if (!target) {
              pseudo.push({ fromR: r, fromC: c, toR: nr, toC: nc });
            } else {
              if (target.color !== turn) pseudo.push({ fromR: r, fromC: c, toR: nr, toC: nc });
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      } else if (p.type === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(nr, nc)) continue;
            const target = board[nr][nc];
            if (!target || target.color !== turn) {
              pseudo.push({ fromR: r, fromC: c, toR: nr, toC: nc });
            }
          }
        }
        // Castling
        const row = turn === 'w' ? 7 : 0;
        const opp = opponent(turn);
        if (r === row && c === 4 && !isSquareAttacked(board, row, 4, opp)) {
          const canK = turn === 'w' ? castling.wK : castling.bK;
          const canQ = turn === 'w' ? castling.wQ : castling.bQ;
          if (
            canK &&
            !board[row][5] &&
            !board[row][6] &&
            board[row][7]?.type === 'r' &&
            board[row][7]?.color === turn &&
            !isSquareAttacked(board, row, 5, opp) &&
            !isSquareAttacked(board, row, 6, opp)
          ) {
            pseudo.push({ fromR: row, fromC: 4, toR: row, toC: 6, castle: 'K' });
          }
          if (
            canQ &&
            !board[row][1] &&
            !board[row][2] &&
            !board[row][3] &&
            board[row][0]?.type === 'r' &&
            board[row][0]?.color === turn &&
            !isSquareAttacked(board, row, 3, opp) &&
            !isSquareAttacked(board, row, 2, opp)
          ) {
            pseudo.push({ fromR: row, fromC: 4, toR: row, toC: 2, castle: 'Q' });
          }
        }
      }
    }
  }

  return pseudo.filter((m) => {
    const { next } = applyMoveToPosition(pos, m);
    return !isInCheck(next.board, turn);
  });
}

function isInsufficientMaterial(board: Array<Array<Piece | null>>): boolean {
  const pieces: Piece[] = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c]) pieces.push(board[r][c]!);
    }
  }
  if (pieces.length === 2) return true; // K vs K
  if (pieces.length === 3) {
    const minor = pieces.find((p) => p.type === 'b' || p.type === 'n');
    if (minor) return true;
  }
  return false;
}

function evaluatePosition(pos: Position): number {
  // Positive = advantage for White
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = pos.board[r][c];
      if (!p) continue;
      let val = PIECE_VALUES[p.type];
      const pr = p.color === 'w' ? r : 7 - r;
      if (p.type === 'p') val += PAWN_PST[pr][c];
      else if (p.type === 'n') val += KNIGHT_PST[pr][c];
      else if (p.type === 'b') val += BISHOP_PST[pr][c];
      else if (p.type === 'q' && pr >= 2 && pr <= 5 && c >= 2 && c <= 5) val += 10;
      score += p.color === 'w' ? val : -val;
    }
  }
  return score;
}

function searchBestMove(pos: Position, depth: number): ChessMove | null {
  const moves = generateLegalMoves(pos);
  if (moves.length === 0) return null;

  // Order captures first for much faster alpha-beta pruning
  moves.sort((a, b) => {
    const capA = pos.board[a.toR][a.toC] ? PIECE_VALUES[pos.board[a.toR][a.toC]!.type] : 0;
    const capB = pos.board[b.toR][b.toC] ? PIECE_VALUES[pos.board[b.toR][b.toC]!.type] : 0;
    return capB - capA;
  });

  const maximizing = pos.turn === 'w';
  let bestMove = moves[0];
  let bestVal = maximizing ? -Infinity : Infinity;
  let alpha = -Infinity;
  let beta = Infinity;

  const alphaBeta = (p: Position, d: number, a: number, b: number): number => {
    const legals = generateLegalMoves(p);
    if (legals.length === 0) {
      if (isInCheck(p.board, p.turn)) {
        return p.turn === 'w' ? -50000 - d : 50000 + d;
      }
      return 0;
    }
    if (d === 0) return evaluatePosition(p);

    legals.sort((m1, m2) => {
      const v1 = p.board[m1.toR][m1.toC] ? PIECE_VALUES[p.board[m1.toR][m1.toC]!.type] : 0;
      const v2 = p.board[m2.toR][m2.toC] ? PIECE_VALUES[p.board[m2.toR][m2.toC]!.type] : 0;
      return v2 - v1;
    });

    if (p.turn === 'w') {
      let best = -Infinity;
      for (const m of legals) {
        const { next } = applyMoveToPosition(p, m);
        const val = alphaBeta(next, d - 1, a, b);
        if (val > best) best = val;
        if (best > a) a = best;
        if (a >= b) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of legals) {
        const { next } = applyMoveToPosition(p, m);
        const val = alphaBeta(next, d - 1, a, b);
        if (val < best) best = val;
        if (best < b) b = best;
        if (a >= b) break;
      }
      return best;
    }
  };

  for (const m of moves) {
    const { next } = applyMoveToPosition(pos, m);
    const val = alphaBeta(next, Math.max(0, depth - 1), alpha, beta);
    if (maximizing) {
      if (val > bestVal) {
        bestVal = val;
        bestMove = m;
      }
      alpha = Math.max(alpha, bestVal);
    } else {
      if (val < bestVal) {
        bestVal = val;
        bestMove = m;
      }
      beta = Math.min(beta, bestVal);
    }
  }
  return bestMove;
}

function pickAiChessMove(pos: Position, mode: ChessMode): ChessMove | null {
  const legal = generateLegalMoves(pos);
  if (legal.length === 0) return null;
  if (mode === 'ai-easy') {
    if (Math.random() < 0.42) return legal[Math.floor(Math.random() * legal.length)];
    return searchBestMove(pos, 1);
  }
  if (mode === 'ai-medium') return searchBestMove(pos, 2);
  return searchBestMove(pos, 3);
}

function formatAlgebraic(
  pos: Position,
  m: ChessMove,
  captured: Piece | null,
  nextPos: Position,
  isMate: boolean,
): string {
  if (m.castle === 'K') return 'O-O';
  if (m.castle === 'Q') return 'O-O-O';
  const piece = pos.board[m.fromR][m.fromC]!;
  const prefix = piece.type === 'p' && captured ? FILES[m.fromC] : FR_PIECE_LETTER[piece.type];
  const cap = captured ? '×' : '';
  const dest = `${FILES[m.toC]}${8 - m.toR}`;
  const promo = m.promotion ? `=${FR_PIECE_LETTER[m.promotion]}` : '';
  const suffix = isMate ? '#' : isInCheck(nextPos.board, nextPos.turn) ? '+' : '';
  return `${prefix}${cap}${dest}${promo}${suffix}`;
}

/**
 * Crisp Staunton-style custom SVG Chess pieces (ivory white vs carved obsidian black)
 */
function StauntonPieceSvg({ piece, sizeClass }: { piece: Piece; sizeClass?: string }) {
  const isW = piece.color === 'w';
  const fill = isW ? '#FFFDF7' : '#23201E';
  const stroke = isW ? '#292524' : '#0C0A09';
  const detail = isW ? '#78716C' : '#D6CFC2';

  return (
    <svg
      viewBox="0 0 45 45"
      className={`${sizeClass ?? 'w-[86%] h-[86%]'} drop-shadow-[0_2px_3px_rgba(0,0,0,0.35)] select-none pointer-events-none`}
    >
      {piece.type === 'p' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" />
          <path d="M14 36h17" stroke={detail} strokeWidth="1.2" />
        </g>
      )}
      {piece.type === 'r' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5" />
          <path d="M34 14l-3 3H14l-3-3" />
          <path d="M31 17v12.5H14V17" />
          <path d="M31 29.5l1.5 2.5h-20l1.5-2.5" />
          <path d="M14 29.5h17M14 17h17" stroke={detail} strokeWidth="1.1" />
        </g>
      )}
      {piece.type === 'n' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" />
          <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4.003 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" />
          <circle cx="15" cy="15.5" r="1.2" fill={detail} stroke="none" />
          <path d="M24.5 10.5c7 2.5 10.5 9.5 10.5 25" fill="none" stroke={detail} strokeWidth="1.1" />
        </g>
      )}
      {piece.type === 'b' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.46 3-2 3-2z" />
          <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z" />
          <circle cx="22.5" cy="8" r="2.5" />
          <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none" stroke={detail} strokeWidth="1.2" />
        </g>
      )}
      {piece.type === 'q' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="6" cy="12" r="2.4" />
          <circle cx="14" cy="9" r="2.4" />
          <circle cx="22.5" cy="8" r="2.4" />
          <circle cx="31" cy="9" r="2.4" />
          <circle cx="39" cy="12" r="2.4" />
          <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z" />
          <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z" />
          <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={detail} strokeWidth="1.1" />
        </g>
      )}
      {piece.type === 'k' && (
        <g fill={fill} stroke={stroke} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth="2" />
          <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5" />
          <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z" />
          <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" fill="none" stroke={detail} strokeWidth="1.1" />
        </g>
      )}
    </svg>
  );
}

const MODE_LABELS: Record<ChessMode, string> = {
  'ai-easy': 'Ordi · Débutant',
  'ai-medium': 'Ordi · Club',
  'ai-hard': 'Ordi · Maître',
  '2p': '2 Joueurs',
};

export function ChessGame({ theme, soundEnabled, onOutcome, onNotify }: RecreGameProps) {
  const [state, setState] = useState<ChessState>(() => {
    const saved = loadSavedGame<ChessState>('chess');
    return saved && saved.position?.board?.length === 8 && saved.status === 'playing'
      ? saved
      : createInitialState('ai-medium', 'w');
  });
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [hintMove, setHintMove] = useState<ChessMove | null>(null);
  const [pendingPromo, setPendingPromo] = useState<ChessMove | null>(null);
  const [history, setHistory] = useState<ChessState[]>([]);
  const [aiThinking, setAiThinking] = useState(false);
  const [flipped, setFlipped] = useState(state.playerColor === 'b');
  const reportedRef = useRef(false);

  useEffect(() => {
    if (state.status === 'playing' && state.moveLog.length > 0) {
      saveGameState('chess', state);
    } else if (state.status !== 'playing') {
      clearSavedGame('chess');
    }
  }, [state]);

  const legalMoves = useMemo(() => generateLegalMoves(state.position), [state.position]);
  const inCheck = useMemo(
    () => isInCheck(state.position.board, state.position.turn),
    [state.position],
  );
  const checkedKing = useMemo(
    () => (inCheck ? findKing(state.position.board, state.position.turn) : null),
    [inCheck, state.position],
  );

  const selectedMoves = useMemo(() => {
    if (!selected) return [];
    return legalMoves.filter((m) => m.fromR === selected[0] && m.fromC === selected[1]);
  }, [selected, legalMoves]);

  const commitMove = (move: ChessMove, curr: ChessState, saveUndo: boolean): ChessState => {
    if (saveUndo) {
      setHistory((h) => [...h.slice(-29), curr]);
    }
    const { next, captured } = applyMoveToPosition(curr.position, move);
    const nextLegals = generateLegalMoves(next);
    const nextInCheck = isInCheck(next.board, next.turn);

    let nextStatus: ChessState['status'] = 'playing';
    let winner: Color | null = null;
    if (nextLegals.length === 0) {
      if (nextInCheck) {
        nextStatus = 'checkmate';
        winner = curr.position.turn;
      } else {
        nextStatus = 'stalemate';
      }
    } else if (isInsufficientMaterial(next.board)) {
      nextStatus = 'draw';
    }

    const notation = formatAlgebraic(
      curr.position,
      move,
      captured,
      next,
      nextStatus === 'checkmate',
    );
    const nextCaptured = {
      w: [...curr.captured.w],
      b: [...curr.captured.b],
    };
    if (captured) {
      if (captured.color === 'w') nextCaptured.w.push(captured.type);
      else nextCaptured.b.push(captured.type);
    }

    if (nextStatus !== 'playing') {
      if (!reportedRef.current) {
        reportedRef.current = true;
        const humanWon = winner === curr.playerColor;
        playRecreSfx(humanWon ? 'win' : 'lose', soundEnabled);
        if (curr.mode !== '2p') {
          onOutcome({ won: humanWon });
        }
      }
    } else if (nextInCheck) {
      playRecreSfx('flag', soundEnabled);
    } else if (captured) {
      playRecreSfx('merge', soundEnabled);
    } else {
      playRecreSfx('drop', soundEnabled);
    }

    return {
      ...curr,
      position: next,
      lastMove: [move.fromR, move.fromC, move.toR, move.toC],
      moveLog: [...curr.moveLog, notation],
      captured: nextCaptured,
      status: nextStatus,
      winner,
    };
  };

  // AI Turn trigger
  useEffect(() => {
    if (
      state.mode === '2p' ||
      state.status !== 'playing' ||
      state.position.turn === state.playerColor
    ) {
      return;
    }
    setAiThinking(true);
    const id = window.setTimeout(() => {
      const aiMove = pickAiChessMove(state.position, state.mode);
      if (aiMove) {
        setState((curr) => commitMove(aiMove, curr, false));
      }
      setAiThinking(false);
    }, 480);
    return () => window.clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.position.turn, state.mode, state.status, state.playerColor]);

  const handleSquareClick = (r: number, c: number) => {
    if (aiThinking || state.status !== 'playing' || pendingPromo) return;
    if (state.mode !== '2p' && state.position.turn !== state.playerColor) return;

    setHintMove(null);

    if (selected) {
      const matching = selectedMoves.find((m) => m.toR === r && m.toC === c);
      if (matching) {
        if (matching.promotion) {
          setPendingPromo(matching);
          return;
        }
        setSelected(null);
        setState((curr) => commitMove(matching, curr, true));
        return;
      }
    }

    const clicked = state.position.board[r][c];
    if (clicked && clicked.color === state.position.turn) {
      if (selected && selected[0] === r && selected[1] === c) {
        setSelected(null);
      } else {
        setSelected([r, c]);
        playRecreSfx('tap', soundEnabled);
      }
    } else {
      setSelected(null);
    }
  };

  const handleChoosePromotion = (type: PieceType) => {
    if (!pendingPromo) return;
    const move: ChessMove = { ...pendingPromo, promotion: type };
    setPendingPromo(null);
    setSelected(null);
    setState((curr) => commitMove(move, curr, true));
  };

  const handleUndo = () => {
    if (aiThinking || history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    reportedRef.current = false;
    setSelected(null);
    setHintMove(null);
    setPendingPromo(null);
    setState(prev);
    playRecreSfx('tap', soundEnabled);
  };

  const handleHint = () => {
    if (aiThinking || state.status !== 'playing') return;
    const best = searchBestMove(state.position, 2);
    if (!best) return;
    setHintMove(best);
    setSelected([best.fromR, best.fromC]);
    playRecreSfx('tap', soundEnabled);
    onNotify(
      `Conseil : ${FILES[best.fromC]}${8 - best.fromR} → ${FILES[best.toC]}${8 - best.toR}`,
      'info',
    );
  };

  const handleRestart = (mode: ChessMode = state.mode, color: Color = state.playerColor) => {
    clearSavedGame('chess');
    reportedRef.current = false;
    setAiThinking(false);
    setHistory([]);
    setSelected(null);
    setHintMove(null);
    setPendingPromo(null);
    setFlipped(color === 'b');
    setState(createInitialState(mode, color));
    playRecreSfx('tap', soundEnabled);
  };

  // Material advantage calculation
  const materialDiff = useMemo(() => {
    let w = 0;
    let b = 0;
    for (const row of state.position.board) {
      for (const cell of row) {
        if (!cell || cell.type === 'k') continue;
        const pts = Math.round(PIECE_VALUES[cell.type] / 100);
        if (cell.color === 'w') w += pts;
        else b += pts;
      }
    }
    return w - b;
  }, [state.position.board]);

  const rowsOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const colsOrder = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const statusLabel =
    state.status === 'checkmate'
      ? `Échec et mat ! Victoire des ${state.winner === 'w' ? 'Blancs' : 'Noirs'}.`
      : state.status === 'stalemate'
        ? 'Pat — partie nulle !'
        : state.status === 'draw'
          ? 'Partie nulle (matériel insuffisant).'
          : aiThinking
            ? 'L’ordinateur calcule son coup…'
            : `Trait aux ${state.position.turn === 'w' ? 'Blancs' : 'Noirs'}${
                inCheck ? ' · Échec !' : ''
              }`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs font-semibold text-[var(--sk-ink)]">
          <span
            className={`w-3.5 h-3.5 rounded-full border ${
              state.position.turn === 'w'
                ? 'bg-[#FFFDF7] border-slate-400'
                : 'bg-[#1F1C1A] border-slate-600'
            }`}
          />
          <span className={inCheck && state.status === 'playing' ? 'text-red-600 dark:text-red-400' : ''}>
            {statusLabel}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            {(['ai-easy', 'ai-medium', 'ai-hard', '2p'] as ChessMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => handleRestart(m, state.playerColor)}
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

          {state.mode !== '2p' && (
            <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
              {(['w', 'b'] as Color[]).map((col) => (
                <button
                  key={col}
                  type="button"
                  onClick={() => handleRestart(state.mode, col)}
                  className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                    state.playerColor === col
                      ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                      : 'text-[var(--sk-muted)]'
                  }`}
                >
                  {col === 'w' ? 'Blancs' : 'Noirs'}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            onClick={handleHint}
            disabled={aiThinking || state.status !== 'playing'}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Lightbulb className="w-3.5 h-3.5 text-amber-500" />
            <span>Indice</span>
          </button>

          <button
            type="button"
            onClick={() => setFlipped((v) => !v)}
            title="Retourner l’échiquier"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <FlipVertical2 className="w-3.5 h-3.5" />
          </button>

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
            onClick={() => handleRestart(state.mode, state.playerColor)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rejouer</span>
          </button>
        </div>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row items-center lg:items-start justify-center gap-6 ${theme.boardClass}`}
      >
        {/* Walnut-Framed Wooden Chessboard */}
        <div className="relative w-full max-w-[496px] p-2.5 sm:p-3 rounded-xl bg-gradient-to-br from-[#4A2E1B] via-[#3A2314] to-[#26160C] border-2 border-[#6B4429]/60 shadow-[0_18px_36px_rgba(0,0,0,0.55)] select-none">
          <div className="grid grid-cols-8 aspect-square rounded-[4px] overflow-hidden border border-black/40">
            {rowsOrder.map((r, rVis) =>
              colsOrder.map((c, cVis) => {
                const isLight = (r + c) % 2 === 0;
                const piece = state.position.board[r][c];
                const isSel = selected?.[0] === r && selected?.[1] === c;
                const targetMove = selectedMoves.find((m) => m.toR === r && m.toC === c);
                const isLast =
                  state.lastMove &&
                  ((state.lastMove[0] === r && state.lastMove[1] === c) ||
                    (state.lastMove[2] === r && state.lastMove[3] === c));
                const isHintSq =
                  hintMove &&
                  ((hintMove.fromR === r && hintMove.fromC === c) ||
                    (hintMove.toR === r && hintMove.toC === c));
                const isKingCheck = checkedKing && checkedKing[0] === r && checkedKing[1] === c;

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleSquareClick(r, c)}
                    aria-label={`${FILES[c]}${8 - r}`}
                    className={`relative flex items-center justify-center cursor-pointer transition-colors ${
                      isKingCheck
                        ? 'bg-[#DC2626]'
                        : isSel
                          ? 'bg-[#D99B26]'
                          : isHintSq
                            ? 'bg-[#10B981]/80'
                            : isLast
                              ? isLight
                                ? 'bg-[#EFE1A8]'
                                : 'bg-[#B99E52]'
                              : isLight
                                ? 'bg-[#F0DFC2]'
                                : 'bg-[#A67851]'
                    }`}
                  >
                    {/* Algebraic rank/file edge labels */}
                    {cVis === 0 && (
                      <span
                        className={`absolute top-0.5 left-1 text-[9px] font-mono-tabular font-bold leading-none ${
                          isLight ? 'text-[#8C613E]' : 'text-[#F0DFC2]'
                        }`}
                      >
                        {8 - r}
                      </span>
                    )}
                    {rVis === 7 && (
                      <span
                        className={`absolute bottom-0.5 right-1 text-[9px] font-mono-tabular font-bold leading-none ${
                          isLight ? 'text-[#8C613E]' : 'text-[#F0DFC2]'
                        }`}
                      >
                        {FILES[c]}
                      </span>
                    )}

                    {/* Piece SVG */}
                    {piece && <StauntonPieceSvg piece={piece} />}

                    {/* Legal Move Indicators (dot on empty, ring on capture) */}
                    {targetMove && !piece && (
                      <span className="w-3 h-3 rounded-full bg-black/28 pointer-events-none" />
                    )}
                    {targetMove && piece && (
                      <span className="absolute inset-1 rounded-full border-[3px] border-black/35 pointer-events-none" />
                    )}
                  </button>
                );
              }),
            )}
          </div>

          {/* Interactive Pawn Promotion Picker */}
          {pendingPromo && (
            <div className="absolute inset-0 rounded-xl bg-black/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-5 text-white z-20">
              <p className="text-sm font-bold">Promotion du pion — choisissez une pièce :</p>
              <div className="flex items-center gap-2.5">
                {(['q', 'r', 'b', 'n'] as PieceType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => handleChoosePromotion(t)}
                    className="w-14 h-14 rounded-xl bg-[#F0DFC2] hover:bg-amber-200 border-2 border-amber-500 flex items-center justify-center cursor-pointer transition-transform hover:scale-105"
                  >
                    <StauntonPieceSvg piece={{ color: state.position.turn, type: t }} />
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Game Over Overlay */}
          {state.status !== 'playing' && (
            <div className="absolute inset-0 rounded-xl bg-black/70 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 p-6 text-center text-white z-20">
              <p className="text-lg font-bold">{statusLabel}</p>
              <p className="text-xs text-white/80 font-mono-tabular">
                {state.moveLog.length} demi-coups joués
              </p>
              <button
                type="button"
                onClick={() => handleRestart(state.mode, state.playerColor)}
                className="px-4 py-2 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-xs font-semibold cursor-pointer"
              >
                Nouvelle partie
              </button>
            </div>
          )}
        </div>

        {/* Side Panel: Captured Pieces + Material Balance + Algebraic Move Log */}
        <div className="w-full lg:w-[250px] space-y-3">
          <div className="rounded-xl bg-black/30 border border-white/15 p-3.5 text-white space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-white/85">Pièces prises (Noirs)</span>
              {materialDiff < 0 && (
                <span className="font-mono-tabular font-bold text-amber-300">+{Math.abs(materialDiff)}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-0.5 min-h-[24px]">
              {state.captured.w.length === 0 ? (
                <span className="text-[11px] text-white/40">Aucune</span>
              ) : (
                state.captured.w.map((t, i) => (
                  <span key={i} className="w-5 h-5 inline-flex items-center justify-center">
                    <StauntonPieceSvg piece={{ color: 'w', type: t }} sizeClass="w-5 h-5" />
                  </span>
                ))
              )}
            </div>

            <div className="border-t border-white/10 pt-2 flex items-center justify-between">
              <span className="font-semibold text-white/85">Pièces prises (Blancs)</span>
              {materialDiff > 0 && (
                <span className="font-mono-tabular font-bold text-amber-300">+{materialDiff}</span>
              )}
            </div>
            <div className="flex flex-wrap gap-0.5 min-h-[24px]">
              {state.captured.b.length === 0 ? (
                <span className="text-[11px] text-white/40">Aucune</span>
              ) : (
                state.captured.b.map((t, i) => (
                  <span key={i} className="w-5 h-5 inline-flex items-center justify-center">
                    <StauntonPieceSvg piece={{ color: 'b', type: t }} sizeClass="w-5 h-5" />
                  </span>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl bg-black/30 border border-white/15 p-3.5 text-white space-y-2">
            <span className="text-xs font-semibold text-white/85 block">Feuille de partie</span>
            {state.moveLog.length === 0 ? (
              <p className="text-[11px] text-white/50">
                Cliquez sur une pièce blanche pour ouvrir la partie.
              </p>
            ) : (
              <div className="max-h-[230px] overflow-y-auto pr-1 space-y-1 font-mono-tabular text-xs">
                {Array.from({ length: Math.ceil(state.moveLog.length / 2) }, (_, idx) => (
                  <div
                    key={idx}
                    className="grid grid-cols-[26px_1fr_1fr] gap-1 py-0.5 border-b border-white/5"
                  >
                    <span className="text-white/45">{idx + 1}.</span>
                    <span className="text-white">{state.moveLog[idx * 2] ?? ''}</span>
                    <span className="text-white/80">{state.moveLog[idx * 2 + 1] ?? ''}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <p className="text-xs text-[var(--sk-muted)]">
        Règles complètes intégrées : petit et grand roque, prise en passant, promotion de pion au
        choix, échec, mat et pat.
      </p>
    </div>
  );
}
