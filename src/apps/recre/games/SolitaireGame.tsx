import { useCallback, useEffect, useRef, useState } from 'react';
import { Lightbulb, RotateCcw, Sparkles, Undo2 } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, formatElapsed, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

type Suit = 'spades' | 'hearts' | 'diamonds' | 'clubs';

interface Card {
  id: string;
  suit: Suit;
  rank: number; // 1 = A ... 13 = K
  faceUp: boolean;
}

interface SolitaireState {
  stock: Card[];
  waste: Card[];
  foundations: [Card[], Card[], Card[], Card[]];
  tableau: Card[][];
  drawCount: 1 | 3;
  moves: number;
  score: number;
  elapsedSec: number;
  won: boolean;
}

type Selection =
  | { source: 'waste' }
  | { source: 'foundation'; index: number }
  | { source: 'tableau'; col: number; cardIndex: number };

const SUITS: Suit[] = ['spades', 'hearts', 'diamonds', 'clubs'];
const SUIT_SYMBOL: Record<Suit, string> = {
  spades: '♠',
  hearts: '♥',
  diamonds: '♦',
  clubs: '♣',
};
const RANK_LABEL = (r: number) =>
  r === 1 ? 'A' : r === 11 ? 'V' : r === 12 ? 'D' : r === 13 ? 'R' : String(r);

function isRed(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds';
}

function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS) {
    for (let rank = 1; rank <= 13; rank++) {
      deck.push({ id: `${suit}-${rank}`, suit, rank, faceUp: false });
    }
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function dealSolitaire(drawCount: 1 | 3): SolitaireState {
  const deck = createDeck();
  const tableau: Card[][] = [];
  let cursor = 0;
  for (let col = 0; col < 7; col++) {
    const pile: Card[] = [];
    for (let row = 0; row <= col; row++) {
      const card = { ...deck[cursor++], faceUp: row === col };
      pile.push(card);
    }
    tableau.push(pile);
  }
  const stock = deck.slice(cursor).map((c) => ({ ...c, faceUp: false }));
  return {
    stock,
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    drawCount,
    moves: 0,
    score: 0,
    elapsedSec: 0,
    won: false,
  };
}

function cloneState(s: SolitaireState): SolitaireState {
  return {
    ...s,
    stock: s.stock.map((c) => ({ ...c })),
    waste: s.waste.map((c) => ({ ...c })),
    foundations: [
      s.foundations[0].map((c) => ({ ...c })),
      s.foundations[1].map((c) => ({ ...c })),
      s.foundations[2].map((c) => ({ ...c })),
      s.foundations[3].map((c) => ({ ...c })),
    ],
    tableau: s.tableau.map((col) => col.map((c) => ({ ...c }))),
  };
}

function canPlaceOnFoundation(card: Card, pile: Card[]): boolean {
  if (pile.length === 0) return card.rank === 1;
  const top = pile[pile.length - 1];
  return top.suit === card.suit && card.rank === top.rank + 1;
}

function canPlaceOnTableau(card: Card, col: Card[]): boolean {
  if (col.length === 0) return card.rank === 13;
  const top = col[col.length - 1];
  return top.faceUp && isRed(card.suit) !== isRed(top.suit) && card.rank === top.rank - 1;
}

function checkWin(s: SolitaireState): boolean {
  return s.foundations.every((f) => f.length === 13);
}

function canAutoFinish(s: SolitaireState): boolean {
  if (s.won || s.stock.length > 0 || s.waste.length > 0) return false;
  return s.tableau.every((col) => col.every((c) => c.faceUp));
}

export function SolitaireGame({ theme, soundEnabled, onOutcome, onNotify }: RecreGameProps) {
  const [state, setState] = useState<SolitaireState>(() => {
    const saved = loadSavedGame<SolitaireState>('solitaire');
    return saved && saved.tableau?.length === 7 && !saved.won ? saved : dealSolitaire(1);
  });
  const [history, setHistory] = useState<SolitaireState[]>([]);
  const [selected, setSelected] = useState<Selection | null>(null);
  const [hintCardId, setHintCardId] = useState<string | null>(null);
  const reportedWinRef = useRef(state.won);

  useEffect(() => {
    if (!state.won) {
      saveGameState('solitaire', state);
    } else {
      clearSavedGame('solitaire');
    }
  }, [state]);

  useEffect(() => {
    if (state.won) return;
    const id = window.setInterval(() => {
      setState((prev) => (prev.won ? prev : { ...prev, elapsedSec: prev.elapsedSec + 1 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.won]);

  const commit = useCallback(
    (next: SolitaireState, sfx: 'card' | 'merge' | 'tap' = 'card') => {
      setHistory((h) => [...h.slice(-39), cloneState(state)]);
      setSelected(null);
      setHintCardId(null);
      const won = checkWin(next);
      const finalState = { ...next, won };
      setState(finalState);
      if (won && !reportedWinRef.current) {
        reportedWinRef.current = true;
        playRecreSfx('win', soundEnabled);
        onOutcome({ won: true, score: finalState.score + 100, timeSec: finalState.elapsedSec });
      } else {
        playRecreSfx(sfx, soundEnabled);
      }
    },
    [state, soundEnabled, onOutcome],
  );

  const handleNewGame = (drawCount: 1 | 3 = state.drawCount) => {
    clearSavedGame('solitaire');
    reportedWinRef.current = false;
    setHistory([]);
    setSelected(null);
    setHintCardId(null);
    setState(dealSolitaire(drawCount));
    playRecreSfx('card', soundEnabled);
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setSelected(null);
    setHintCardId(null);
    setState(prev);
    playRecreSfx('tap', soundEnabled);
  };

  const handleStockClick = () => {
    if (state.won) return;
    const next = cloneState(state);
    if (next.stock.length === 0) {
      if (next.waste.length === 0) return;
      next.stock = next.waste.reverse().map((c) => ({ ...c, faceUp: false }));
      next.waste = [];
      next.moves += 1;
      commit(next, 'tap');
      return;
    }
    const count = Math.min(next.drawCount, next.stock.length);
    for (let i = 0; i < count; i++) {
      const c = next.stock.pop()!;
      c.faceUp = true;
      next.waste.push(c);
    }
    next.moves += 1;
    commit(next, 'card');
  };

  const tryAutoMoveCard = (source: Selection): boolean => {
    const next = cloneState(state);
    let moving: Card[] = [];

    if (source.source === 'waste') {
      if (next.waste.length === 0) return false;
      moving = [next.waste[next.waste.length - 1]];
    } else if (source.source === 'tableau') {
      const col = next.tableau[source.col];
      if (!col || source.cardIndex >= col.length || !col[source.cardIndex].faceUp) return false;
      moving = col.slice(source.cardIndex);
    } else {
      return false;
    }

    // 1. Try foundations first if moving a single card
    if (moving.length === 1) {
      for (let f = 0; f < 4; f++) {
        if (canPlaceOnFoundation(moving[0], next.foundations[f])) {
          if (source.source === 'waste') {
            next.waste.pop();
          } else if (source.source === 'tableau') {
            next.tableau[source.col].pop();
            const rest = next.tableau[source.col];
            if (rest.length > 0 && !rest[rest.length - 1].faceUp) {
              rest[rest.length - 1].faceUp = true;
              next.score += 5;
            }
          }
          next.foundations[f].push(moving[0]);
          next.moves += 1;
          next.score += 10;
          commit(next, 'merge');
          return true;
        }
      }
    }

    // 2. Try tableau columns
    for (let targetCol = 0; targetCol < 7; targetCol++) {
      if (source.source === 'tableau' && source.col === targetCol) continue;
      if (canPlaceOnTableau(moving[0], next.tableau[targetCol])) {
        // Avoid pointless King-on-empty-column shuffle
        if (
          source.source === 'tableau' &&
          source.cardIndex === 0 &&
          next.tableau[targetCol].length === 0
        ) {
          continue;
        }
        if (source.source === 'waste') {
          next.waste.pop();
          next.score += 5;
        } else if (source.source === 'tableau') {
          next.tableau[source.col].splice(source.cardIndex);
          const rest = next.tableau[source.col];
          if (rest.length > 0 && !rest[rest.length - 1].faceUp) {
            rest[rest.length - 1].faceUp = true;
            next.score += 5;
          }
        }
        next.tableau[targetCol].push(...moving);
        next.moves += 1;
        commit(next, 'card');
        return true;
      }
    }
    return false;
  };

  const tryMoveSelectedToFoundation = (fIndex: number) => {
    if (!selected) return;
    const next = cloneState(state);
    let card: Card | undefined;
    if (selected.source === 'waste') {
      card = next.waste[next.waste.length - 1];
    } else if (selected.source === 'tableau') {
      const col = next.tableau[selected.col];
      if (selected.cardIndex !== col.length - 1) return;
      card = col[col.length - 1];
    }
    if (!card || !canPlaceOnFoundation(card, next.foundations[fIndex])) {
      setSelected(null);
      return;
    }
    if (selected.source === 'waste') {
      next.waste.pop();
    } else if (selected.source === 'tableau') {
      next.tableau[selected.col].pop();
      const rest = next.tableau[selected.col];
      if (rest.length > 0 && !rest[rest.length - 1].faceUp) {
        rest[rest.length - 1].faceUp = true;
        next.score += 5;
      }
    }
    next.foundations[fIndex].push(card);
    next.moves += 1;
    next.score += 10;
    commit(next, 'merge');
  };

  const tryMoveSelectedToTableau = (targetCol: number) => {
    if (!selected) return;
    const next = cloneState(state);
    let moving: Card[] = [];

    if (selected.source === 'waste') {
      if (next.waste.length === 0) return;
      moving = [next.waste[next.waste.length - 1]];
    } else if (selected.source === 'foundation') {
      const f = next.foundations[selected.index];
      if (f.length === 0) return;
      moving = [f[f.length - 1]];
    } else if (selected.source === 'tableau') {
      if (selected.col === targetCol) {
        // Clicking the same card again triggers smart auto-move
        tryAutoMoveCard(selected);
        return;
      }
      moving = next.tableau[selected.col].slice(selected.cardIndex);
    }

    if (moving.length === 0 || !canPlaceOnTableau(moving[0], next.tableau[targetCol])) {
      setSelected(null);
      return;
    }

    if (selected.source === 'waste') {
      next.waste.pop();
      next.score += 5;
    } else if (selected.source === 'foundation') {
      next.foundations[selected.index].pop();
      next.score = Math.max(0, next.score - 10);
    } else if (selected.source === 'tableau') {
      next.tableau[selected.col].splice(selected.cardIndex);
      const rest = next.tableau[selected.col];
      if (rest.length > 0 && !rest[rest.length - 1].faceUp) {
        rest[rest.length - 1].faceUp = true;
        next.score += 5;
      }
    }
    next.tableau[targetCol].push(...moving);
    next.moves += 1;
    commit(next, 'card');
  };

  const handleAutoComplete = () => {
    const next = cloneState(state);
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (let col = 0; col < 7; col++) {
        const pile = next.tableau[col];
        if (pile.length === 0) continue;
        const top = pile[pile.length - 1];
        for (let f = 0; f < 4; f++) {
          if (canPlaceOnFoundation(top, next.foundations[f])) {
            pile.pop();
            next.foundations[f].push(top);
            next.moves += 1;
            next.score += 10;
            progressed = true;
            break;
          }
        }
      }
    }
    commit(next, 'merge');
  };

  const handleHint = () => {
    // 1. Check tableau top to foundation
    for (let col = 0; col < 7; col++) {
      const pile = state.tableau[col];
      if (pile.length === 0) continue;
      const top = pile[pile.length - 1];
      if (state.foundations.some((f) => canPlaceOnFoundation(top, f))) {
        setHintCardId(top.id);
        playRecreSfx('tap', soundEnabled);
        return;
      }
    }
    // 2. Check waste top
    if (state.waste.length > 0) {
      const top = state.waste[state.waste.length - 1];
      if (
        state.foundations.some((f) => canPlaceOnFoundation(top, f)) ||
        state.tableau.some((col) => canPlaceOnTableau(top, col))
      ) {
        setHintCardId(top.id);
        playRecreSfx('tap', soundEnabled);
        return;
      }
    }
    // 3. Check tableau stack moves that reveal a hidden card or vacate a column usefully
    for (let col = 0; col < 7; col++) {
      const pile = state.tableau[col];
      const firstFaceUp = pile.findIndex((c) => c.faceUp);
      if (firstFaceUp < 0) continue;
      const candidate = pile[firstFaceUp];
      for (let target = 0; target < 7; target++) {
        if (target === col) continue;
        if (firstFaceUp === 0 && state.tableau[target].length === 0) continue;
        if (canPlaceOnTableau(candidate, state.tableau[target])) {
          setHintCardId(candidate.id);
          playRecreSfx('tap', soundEnabled);
          return;
        }
      }
    }
    onNotify(
      state.stock.length > 0 || state.waste.length > 0
        ? 'Essayez de piocher dans le talon en haut à gauche.'
        : 'Aucun coup évident trouvé — vous pouvez annuler ou relancer une donne.',
      'info',
    );
  };

  const autoFinishReady = canAutoFinish(state);
  const wasteVisible = state.waste.slice(-3);

  return (
    <div className="space-y-4">
      {/* Top Controls & HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
          <span className="text-[var(--sk-muted)]">
            Score : <strong className="text-[var(--sk-ink)]">{state.score}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Coups : <strong className="text-[var(--sk-ink)]">{state.moves}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Temps : <strong className="text-[var(--sk-ink)]">{formatElapsed(state.elapsedSec)}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            {([1, 3] as const).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => handleNewGame(n)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  state.drawCount === n
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                Tirage {n}
              </button>
            ))}
          </div>

          {autoFinishReady && (
            <button
              type="button"
              onClick={handleAutoComplete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Fin automatique</span>
            </button>
          )}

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
            disabled={history.length === 0}
            onClick={handleUndo}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>Annuler</span>
          </button>

          <button
            type="button"
            onClick={() => handleNewGame(state.drawCount)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Nouvelle donne</span>
          </button>
        </div>
      </div>

      {/* Tabletop Felt / Wood / Linen / Slate Arena */}
      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-4 sm:p-6 transition-all ${theme.boardClass}`}
      >
        {/* Top Row: Stock + Waste | 4 Foundations */}
        <div className="grid grid-cols-7 gap-2 sm:gap-3 mb-6">
          {/* Stock */}
          <button
            type="button"
            onClick={handleStockClick}
            aria-label="Piocher dans le talon"
            className="aspect-[5/7] max-w-[100px] w-full rounded-xl border-2 border-dashed border-white/25 bg-black/15 hover:bg-black/25 flex items-center justify-center cursor-pointer transition-transform active:scale-95 relative overflow-hidden"
          >
            {state.stock.length > 0 ? (
              <CardBack count={state.stock.length} />
            ) : (
              <RotateCcw className={`w-5 h-5 ${theme.boardMutedClass}`} />
            )}
          </button>

          {/* Waste */}
          <div className="col-span-2 relative flex items-start">
            {wasteVisible.length === 0 ? (
              <div className="aspect-[5/7] max-w-[100px] w-full rounded-xl border border-white/15 bg-black/10" />
            ) : (
              <div className="relative h-full w-full min-h-[112px] sm:min-h-[138px]">
                {wasteVisible.map((card, i) => {
                  const isTop = i === wasteVisible.length - 1;
                  const isSel = isTop && selected?.source === 'waste';
                  const isHint = hintCardId === card.id;
                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={!isTop}
                      onClick={() => {
                        if (!isTop) return;
                        if (selected?.source === 'waste') {
                          tryAutoMoveCard({ source: 'waste' });
                        } else {
                          setSelected({ source: 'waste' });
                        }
                      }}
                      onDoubleClick={() => {
                        if (isTop) tryAutoMoveCard({ source: 'waste' });
                      }}
                      style={{ left: `${i * 22}px` }}
                      className={`absolute top-0 aspect-[5/7] w-[78px] sm:w-[96px] rounded-xl bg-[#FDFBF6] border text-left p-1 sm:p-1.5 shadow-[0_4px_10px_rgba(0,0,0,0.3)] transition-all select-none ${
                        isTop ? 'cursor-pointer hover:-translate-y-0.5' : 'pointer-events-none opacity-95'
                      } ${
                        isSel
                          ? 'ring-3 ring-amber-400 border-amber-500 -translate-y-1'
                          : isHint
                            ? 'ring-3 ring-emerald-400 border-emerald-500'
                            : 'border-[#D5CCB9]'
                      }`}
                    >
                      <PlayingCardFace card={card} />
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 4 Foundations */}
          {state.foundations.map((pile, fIndex) => {
            const top = pile[pile.length - 1];
            const isSel = selected?.source === 'foundation' && selected.index === fIndex;
            return (
              <button
                key={fIndex}
                type="button"
                onClick={() => {
                  if (selected) {
                    tryMoveSelectedToFoundation(fIndex);
                  } else if (top) {
                    setSelected({ source: 'foundation', index: fIndex });
                  }
                }}
                className={`aspect-[5/7] max-w-[100px] w-full rounded-xl border-2 flex items-center justify-center cursor-pointer transition-all relative ${
                  top
                    ? `bg-[#FDFBF6] text-left p-1 sm:p-1.5 shadow-[0_4px_10px_rgba(0,0,0,0.28)] ${
                        isSel ? 'ring-3 ring-amber-400 border-amber-500' : 'border-[#D5CCB9]'
                      }`
                    : 'border-dashed border-white/25 bg-black/15 hover:bg-black/25'
                }`}
              >
                {top ? (
                  <PlayingCardFace card={top} />
                ) : (
                  <span className={`text-2xl font-serif opacity-40 ${theme.boardTextClass}`}>
                    {SUIT_SYMBOL[SUITS[fIndex]]}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Tableau: 7 Columns */}
        <div className="grid grid-cols-7 gap-2 sm:gap-3 min-h-[380px] sm:min-h-[460px]">
          {state.tableau.map((col, colIndex) => (
            <div key={colIndex} className="relative">
              {col.length === 0 ? (
                <button
                  type="button"
                  onClick={() => tryMoveSelectedToTableau(colIndex)}
                  className="aspect-[5/7] max-w-[100px] w-full rounded-xl border-2 border-dashed border-white/20 bg-black/10 hover:bg-black/20 flex items-center justify-center cursor-pointer"
                >
                  <span className={`text-xs font-semibold opacity-40 ${theme.boardTextClass}`}>
                    R
                  </span>
                </button>
              ) : (
                col.map((card, cardIdx) => {
                  let topOffset = 0;
                  for (let k = 0; k < cardIdx; k++) {
                    topOffset += col[k].faceUp ? 27 : 12;
                  }
                  const isSel =
                    selected?.source === 'tableau' &&
                    selected.col === colIndex &&
                    cardIdx >= selected.cardIndex;
                  const isHint = hintCardId === card.id;

                  return (
                    <button
                      key={card.id}
                      type="button"
                      disabled={!card.faceUp}
                      onClick={() => {
                        if (!card.faceUp) return;
                        if (selected) {
                          tryMoveSelectedToTableau(colIndex);
                        } else {
                          setSelected({ source: 'tableau', col: colIndex, cardIndex: cardIdx });
                        }
                      }}
                      onDoubleClick={() => {
                        if (card.faceUp) {
                          tryAutoMoveCard({ source: 'tableau', col: colIndex, cardIndex: cardIdx });
                        }
                      }}
                      style={{ top: `${topOffset}px` }}
                      className={`absolute left-0 right-0 max-w-[100px] aspect-[5/7] w-full rounded-xl transition-all select-none overflow-hidden ${
                        card.faceUp
                          ? `bg-[#FDFBF6] border text-left p-1 sm:p-1.5 shadow-[0_4px_10px_rgba(0,0,0,0.3)] cursor-pointer ${
                              isSel
                                ? 'ring-3 ring-amber-400 border-amber-500 z-20'
                                : isHint
                                  ? 'ring-3 ring-emerald-400 border-emerald-500 z-20'
                                  : 'border-[#D5CCB9] hover:brightness-[0.99]'
                            }`
                          : 'shadow-sm pointer-events-none'
                      }`}
                    >
                      {card.faceUp ? <PlayingCardFace card={card} /> : <CardBack />}
                    </button>
                  );
                })
              )}
            </div>
          ))}
        </div>

        {/* Win Banner */}
        {state.won && (
          <div className="mt-4 p-4 rounded-xl bg-black/55 border border-white/20 text-white flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-bold">Partie gagnée !</p>
              <p className="text-xs text-white/80 font-mono-tabular">
                {state.moves} coups · {formatElapsed(state.elapsedSec)} · Score {state.score + 100}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleNewGame(state.drawCount)}
              className="px-4 py-2 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-white text-xs font-semibold cursor-pointer"
            >
              Rejouer
            </button>
          </div>
        )}
      </div>

      <p className="text-xs text-[var(--sk-muted)]">
        Astuce : cliquez une carte puis sa destination, ou double-cliquez une carte pour la placer
        automatiquement au meilleur endroit.
      </p>
    </div>
  );
}

function CardBack({ count }: { count?: number }) {
  return (
    <div className="absolute inset-0 rounded-xl bg-[#FDFBF6] p-[3px] border border-[#D4CBB8]">
      <div className="w-full h-full rounded-[8px] bg-gradient-to-br from-[#8F1D24] via-[#6B1319] to-[#4A0B10] p-1 flex items-center justify-center">
        <div className="w-full h-full rounded-[5px] border border-[#E6C27A]/60 bg-[repeating-linear-gradient(45deg,rgba(230,194,122,0.14)_0,rgba(230,194,122,0.14)_3px,transparent_3px,transparent_7px),repeating-linear-gradient(-45deg,rgba(230,194,122,0.14)_0,rgba(230,194,122,0.14)_3px,transparent_3px,transparent_7px)] flex items-center justify-center">
          {count !== undefined ? (
            <span className="px-2 py-0.5 rounded-full bg-[#3A090C]/90 border border-[#E6C27A]/60 font-mono-tabular text-[11px] font-bold text-[#F8E7BF]">
              {count}
            </span>
          ) : (
            <div className="w-4 h-4 rotate-45 border border-[#E6C27A]/55 bg-[#8F1D24]/70" />
          )}
        </div>
      </div>
    </div>
  );
}

// Traditional pip coordinates [x%, y%, flipped?] inside the central pip area (viewBox 0 0 60 88)
const PIP_LAYOUTS: Record<number, Array<[number, number, boolean?]>> = {
  2: [
    [30, 18],
    [30, 70, true],
  ],
  3: [
    [30, 16],
    [30, 44],
    [30, 72, true],
  ],
  4: [
    [18, 18],
    [42, 18],
    [18, 70, true],
    [42, 70, true],
  ],
  5: [
    [18, 18],
    [42, 18],
    [30, 44],
    [18, 70, true],
    [42, 70, true],
  ],
  6: [
    [18, 16],
    [42, 16],
    [18, 44],
    [42, 44],
    [18, 72, true],
    [42, 72, true],
  ],
  7: [
    [18, 16],
    [42, 16],
    [30, 30],
    [18, 44],
    [42, 44],
    [18, 72, true],
    [42, 72, true],
  ],
  8: [
    [18, 15],
    [42, 15],
    [30, 29],
    [18, 44],
    [42, 44],
    [30, 59, true],
    [18, 73, true],
    [42, 73, true],
  ],
  9: [
    [17, 14],
    [43, 14],
    [17, 34],
    [43, 34],
    [30, 44],
    [17, 54, true],
    [43, 54, true],
    [17, 74, true],
    [43, 74, true],
  ],
  10: [
    [17, 14],
    [43, 14],
    [30, 24],
    [17, 34],
    [43, 34],
    [17, 54, true],
    [43, 54, true],
    [30, 64, true],
    [17, 74, true],
    [43, 74, true],
  ],
};

function SuitSvgIcon({
  suit,
  x,
  y,
  size,
  flipped,
}: {
  suit: Suit;
  x: number;
  y: number;
  size: number;
  flipped?: boolean;
}) {
  const fill = isRed(suit) ? '#C62828' : '#1A1D24';
  const s = size / 24;
  return (
    <g
      transform={`translate(${x}, ${y}) ${flipped ? 'rotate(180)' : ''} scale(${s}) translate(-12, -12)`}
      fill={fill}
    >
      {suit === 'hearts' && (
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      )}
      {suit === 'diamonds' && <path d="M12 2L21 12L12 22L3 12Z" />}
      {suit === 'spades' && (
        <path d="M12 2C9 6.5 3 10.2 3 14.5C3 17.3 5.2 19 7.6 19C9.3 19 10.6 18.2 11.3 17.1C11.1 19 10.2 20.5 8.8 21.6H15.2C13.8 20.5 12.9 19 12.7 17.1C13.4 18.2 14.7 19 16.4 19C18.8 19 21 17.3 21 14.5C21 10.2 15 6.5 12 2Z" />
      )}
      {suit === 'clubs' && (
        <path d="M12 3A4.2 4.2 0 1 0 9.1 10.3A4.2 4.2 0 1 0 11.2 17.3C11 19.1 10.1 20.5 8.8 21.6H15.2C13.9 20.5 13 19.1 12.8 17.3A4.2 4.2 0 1 0 14.9 10.3A4.2 4.2 0 1 0 12 3Z" />
      )}
    </g>
  );
}

function RoyalCourtFigure({ rank, suit }: { rank: 11 | 12 | 13; suit: Suit }) {
  const red = isRed(suit);
  const primary = red ? '#B91C1C' : '#1E293B';
  const secondary = red ? '#1D4ED8' : '#991B1B';
  const gold = '#D99B26';
  const skin = '#F6D7B7';

  return (
    <svg viewBox="0 0 60 88" className="w-full h-full">
      {/* Ornate double court border */}
      <rect
        x="4"
        y="4"
        width="52"
        height="80"
        rx="4"
        fill={red ? '#FFF8F1' : '#F4F6FA'}
        stroke={gold}
        strokeWidth="1.4"
      />
      <rect
        x="6.5"
        y="6.5"
        width="47"
        height="75"
        rx="2.5"
        fill="none"
        stroke={primary}
        strokeOpacity="0.25"
        strokeWidth="0.8"
      />

      {/* Royal Mantle & Torso */}
      <path
        d="M11 81 C12 58 20 51 30 51 C40 51 48 58 49 81 Z"
        fill={primary}
      />
      {/* Diagonal royal sash / tunic */}
      <path d="M20 52 L42 81 L32 81 L15 58 Z" fill={secondary} />
      <path d="M24 52 L36 52 L30 68 Z" fill={gold} />

      {/* Ermine / ruffled royal collar */}
      <path
        d="M21 51 Q30 57 39 51 Q37 46 30 46 Q23 46 21 51 Z"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="0.8"
      />

      {/* Character-specific hair / beard / headgear */}
      {rank === 11 && (
        <>
          {/* Valet: noble feathered cap & bobbed hair */}
          <path d="M19 36 C19 25 41 25 41 36 L40 42 L20 42 Z" fill="#5C3A21" />
          <circle cx="30" cy="37" r="9.5" fill={skin} stroke="#D4A67A" strokeWidth="0.7" />
          {/* Noble beret cap */}
          <path d="M17 31 Q30 19 44 29 L41 34 Q30 28 19 34 Z" fill={secondary} />
          <path d="M38 25 Q47 16 49 23 Q44 25 40 28 Z" fill={gold} />
          {/* Halberd / royal staff on side */}
          <line x1="47" y1="22" x2="47" y2="79" stroke="#64748B" strokeWidth="1.8" />
          <path d="M47 22 L53 27 L47 33 Z" fill={gold} />
        </>
      )}

      {rank === 12 && (
        <>
          {/* Dame: flowing hair, golden diadem, holding rose */}
          <path d="M17 34 C15 47 17 55 21 58 L39 58 C43 55 45 47 43 34 Z" fill="#6B3E26" />
          <circle cx="30" cy="38" r="9.5" fill={skin} stroke="#D4A67A" strokeWidth="0.7" />
          {/* Flowing bangs */}
          <path d="M20.5 35 Q26 28 30 33 Q34 28 39.5 35 Q38 26 30 26 Q22 26 20.5 35 Z" fill="#6B3E26" />
          {/* Golden Queen Diadem */}
          <path d="M21 29 L24 20 L30 25 L36 20 L39 29 Z" fill={gold} stroke="#92400E" strokeWidth="0.7" />
          <circle cx="30" cy="24" r="1.6" fill={red ? '#DC2626' : '#2563EB'} />
          {/* Pearl necklace */}
          <path d="M24 49 Q30 53 36 49" fill="none" stroke="#FFFFFF" strokeWidth="1.5" strokeDasharray="1.5 1.8" />
          {/* Rose held on side */}
          <line x1="46" y1="53" x2="43" y2="72" stroke="#15803D" strokeWidth="1.5" />
          <circle cx="46" cy="51" r="3.8" fill="#E11D48" />
          <circle cx="46" cy="51" r="1.6" fill="#FDA4AF" />
        </>
      )}

      {rank === 13 && (
        <>
          {/* Roi: sovereign crown, curly mane, royal beard & scepter */}
          <path d="M17 33 C16 42 18 48 21 50 L39 50 C42 48 44 42 43 33 Z" fill="#94A3B8" />
          <circle cx="30" cy="37" r="9.5" fill={skin} stroke="#D4A67A" strokeWidth="0.7" />
          {/* Royal beard & mustache */}
          <path d="M21 40 C22 49 38 49 39 40 C36 43 24 43 21 40 Z" fill="#CBD5E1" stroke="#64748B" strokeWidth="0.6" />
          <path d="M25 40 Q30 38 35 40" stroke="#64748B" strokeWidth="1.2" fill="none" strokeLinecap="round" />
          {/* Sovereign 3-point Crown */}
          <path d="M19 29 L20 17 L26 24 L30 15 L34 24 L40 17 L41 29 Z" fill={gold} stroke="#92400E" strokeWidth="0.7" />
          <circle cx="30" cy="15" r="1.5" fill={red ? '#DC2626' : '#1D4ED8'} />
          <rect x="19" y="27.5" width="22" height="2.6" rx="1" fill={primary} />
          {/* Royal Sword / Scepter */}
          <line x1="47" y1="26" x2="47" y2="78" stroke={gold} strokeWidth="2" />
          <line x1="43" y1="62" x2="51" y2="62" stroke={gold} strokeWidth="2" strokeLinecap="round" />
          <circle cx="47" cy="24" r="3" fill={gold} stroke="#92400E" strokeWidth="0.6" />
        </>
      )}

      {/* Expressive eyes & mouth */}
      <circle cx="26.8" cy="36.2" r="1.15" fill="#1E293B" />
      <circle cx="33.2" cy="36.2" r="1.15" fill="#1E293B" />
      {rank !== 13 && (
        <path
          d="M27.6 41.2 Q30 43.2 32.4 41.2"
          fill="none"
          stroke="#9A5B47"
          strokeWidth="1"
          strokeLinecap="round"
        />
      )}

      {/* Suit Emblem Badge in upper corner of portrait */}
      <SuitSvgIcon suit={suit} x={13.5} y={14.5} size={10} />
      <SuitSvgIcon suit={suit} x={46.5} y={73.5} size={10} flipped />
    </svg>
  );
}

function PlayingCardFace({ card }: { card: Card }) {
  const red = isRed(card.suit);
  const colorClass = red ? 'text-[#C62828]' : 'text-[#1A1D24]';
  const sym = SUIT_SYMBOL[card.suit];
  const rank = RANK_LABEL(card.rank);
  const isCourt = card.rank >= 11;

  return (
    <div className={`w-full h-full flex flex-col justify-between ${colorClass}`}>
      {/* Top Index Strip (always clearly visible in stacked tableau columns) */}
      <div className="flex items-center justify-between leading-none px-0.5 shrink-0">
        <span className="text-[11px] sm:text-xs font-extrabold font-mono-tabular">{rank}</span>
        <span className="text-[11px] sm:text-xs">{sym}</span>
      </div>

      {/* Center Artwork: Ornate Ace / Traditional Pips (2–10) / Illustrated Royal Figure (V, D, R) */}
      <div className="flex-1 min-h-0 w-full flex items-center justify-center py-0.5">
        {isCourt ? (
          <RoyalCourtFigure rank={card.rank as 11 | 12 | 13} suit={card.suit} />
        ) : card.rank === 1 ? (
          <svg viewBox="0 0 60 88" className="w-full h-full">
            <circle
              cx="30"
              cy="44"
              r="21"
              fill="none"
              stroke={red ? '#C62828' : '#1A1D24'}
              strokeOpacity="0.16"
              strokeWidth="1.2"
              strokeDasharray="3 2.5"
            />
            <SuitSvgIcon suit={card.suit} x={30} y={44} size={34} />
          </svg>
        ) : (
          <svg viewBox="0 0 60 88" className="w-full h-full">
            {(PIP_LAYOUTS[card.rank] ?? []).map(([px, py, flipped], i) => (
              <SuitSvgIcon
                key={i}
                suit={card.suit}
                x={px}
                y={py}
                size={card.rank >= 9 ? 13 : card.rank >= 6 ? 14.5 : 16.5}
                flipped={flipped}
              />
            ))}
          </svg>
        )}
      </div>

      {/* Bottom Inverted Index */}
      <div className="flex items-center justify-between leading-none px-0.5 rotate-180 opacity-65 shrink-0">
        <span className="text-[9px] font-bold font-mono-tabular">{rank}</span>
        <span className="text-[9px]">{sym}</span>
      </div>
    </div>
  );
}

