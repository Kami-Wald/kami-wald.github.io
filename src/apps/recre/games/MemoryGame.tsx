import { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, formatElapsed, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

type MemorySize = '4x4' | '6x4' | '6x6';

const SIZE_CFG: Record<MemorySize, { label: string; cols: number; pairs: number }> = {
  '4x4': { label: '4×4 (8 paires)', cols: 4, pairs: 8 },
  '6x4': { label: '6×4 (12 paires)', cols: 6, pairs: 12 },
  '6x6': { label: '6×6 (18 paires)', cols: 6, pairs: 18 },
};

interface MemoryIllustration {
  id: string;
  label: string;
  bg: string;
}

const ILLUSTRATIONS: MemoryIllustration[] = [
  { id: 'fox', label: 'Renard', bg: '#FEF3C7' },
  { id: 'whale', label: 'Baleine', bg: '#E0F2FE' },
  { id: 'balloon', label: 'Montgolfière', bg: '#FCE7F3' },
  { id: 'lighthouse', label: 'Phare', bg: '#DBEAFE' },
  { id: 'coffee', label: 'Café chaud', bg: '#F5ECE1' },
  { id: 'guitar', label: 'Guitare', bg: '#FFEDD5' },
  { id: 'sunflower', label: 'Tournesol', bg: '#FEF9C3' },
  { id: 'sailboat', label: 'Voilier', bg: '#CCFBF1' },
  { id: 'butterfly', label: 'Papillon', bg: '#F3E8FF' },
  { id: 'owl', label: 'Hibou', bg: '#E2E8F0' },
  { id: 'croissant', label: 'Croissant', bg: '#FEF3C7' },
  { id: 'mushroom', label: 'Champignon', bg: '#DCFCE7' },
  { id: 'saturn', label: 'Saturne', bg: '#EDE9FE' },
  { id: 'cat', label: 'Chat noir', bg: '#E0E7FF' },
  { id: 'compass', label: 'Boussole', bg: '#FEF3C7' },
  { id: 'cherries', label: 'Cerises', bg: '#FFE4E6' },
  { id: 'mountain', label: 'Montagne', bg: '#E0F2FE' },
  { id: 'crown', label: 'Couronne', bg: '#FEF9C3' },
];

function IllustratedMotif({ id }: { id: string }) {
  switch (id) {
    case 'fox':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="14,14 26,24 14,32" fill="#EA580C" />
          <polygon points="50,14 38,24 50,32" fill="#EA580C" />
          <polygon points="16,18 23,24 16,28" fill="#FFF7ED" />
          <polygon points="48,18 41,24 48,28" fill="#FFF7ED" />
          <path d="M14 30 Q32 16 50 30 L45 48 L32 54 L19 48 Z" fill="#F97316" />
          <path d="M16 38 L32 54 L19 48 Z" fill="#FFFDF9" />
          <path d="M48 38 L32 54 L45 48 Z" fill="#FFFDF9" />
          <circle cx="24" cy="36" r="2.6" fill="#1E293B" />
          <circle cx="40" cy="36" r="2.6" fill="#1E293B" />
          <circle cx="32" cy="46" r="3" fill="#1E293B" />
        </svg>
      );
    case 'whale':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <path d="M29 14 Q25 10 22 14 M31 14 Q35 10 38 14 M30 13 V22" stroke="#38BDF8" strokeWidth="2.5" fill="none" strokeLinecap="round" />
          <path d="M12 42 C12 27 25 22 38 25 C46 27 48 35 54 31 C56 36 53 41 49 41 C45 48 20 50 12 42 Z" fill="#0284C7" />
          <path d="M14 42 Q26 47 41 43 Q32 49 16 46 Z" fill="#BAE6FD" />
          <circle cx="22" cy="35" r="2.3" fill="#0F172A" />
          <path d="M8 52 Q16 48 24 52 T40 52 T56 52" stroke="#0369A1" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'balloon':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <path d="M32 8 C19 8 13 18 16 30 C18 37 24 42 26 45 H38 C40 42 46 37 48 30 C51 18 45 8 32 8 Z" fill="#E11D48" />
          <path d="M32 8 C26 14 25 32 28 45 H36 C39 32 38 14 32 8 Z" fill="#FBBF24" />
          <line x1="27" y1="45" x2="28" y2="51" stroke="#78350F" strokeWidth="1.5" />
          <line x1="37" y1="45" x2="36" y2="51" stroke="#78350F" strokeWidth="1.5" />
          <rect x="26" y="51" width="12" height="7" rx="2" fill="#92400E" />
        </svg>
      );
    case 'lighthouse':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="36,16 58,9 58,23" fill="#FDE047" fillOpacity="0.65" />
          <polygon points="24,54 27,20 37,20 40,54" fill="#FFFFFF" stroke="#334155" strokeWidth="1.2" />
          <polygon points="26,30 38,30 39,38 25,38" fill="#DC2626" />
          <polygon points="24.5,45 39.5,45 40,53 24,53" fill="#DC2626" />
          <rect x="26" y="13" width="12" height="7" rx="1" fill="#FACC15" stroke="#1E293B" strokeWidth="1.2" />
          <polygon points="24,13 32,7 40,13" fill="#B91C1C" />
          <path d="M10 56 Q32 50 54 56" stroke="#1D4ED8" strokeWidth="4" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'coffee':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <path d="M24 19 Q21 14 24 10 M32 18 Q29 13 32 9 M40 19 Q37 14 40 10" stroke="#A16207" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <path d="M16 25 H44 V39 C44 46 38 50 30 50 C22 50 16 46 16 39 Z" fill="#FFFFFF" stroke="#78350F" strokeWidth="2" />
          <path d="M44 29 H49 C53 29 53 39 49 39 H44" fill="none" stroke="#78350F" strokeWidth="2.5" />
          <ellipse cx="30" cy="25" rx="13" ry="3.5" fill="#78350F" />
          <ellipse cx="30" cy="53" rx="20" ry="3.5" fill="#D6C4B0" />
        </svg>
      );
    case 'guitar':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <g transform="rotate(-35 32 32)">
            <rect x="29" y="6" width="6" height="24" rx="1" fill="#78350F" />
            <rect x="27" y="4" width="10" height="7" rx="2" fill="#451A03" />
            <ellipse cx="32" cy="36" rx="11" ry="9" fill="#D97706" />
            <ellipse cx="32" cy="48" rx="14" ry="11" fill="#D97706" />
            <circle cx="32" cy="39" r="4.5" fill="#451A03" stroke="#FEF3C7" strokeWidth="1.2" />
            <rect x="27" y="50" width="10" height="2.6" rx="1" fill="#451A03" />
            <line x1="31" y1="8" x2="31" y2="50" stroke="#FEF3C7" strokeWidth="0.9" />
            <line x1="33" y1="8" x2="33" y2="50" stroke="#FEF3C7" strokeWidth="0.9" />
          </g>
        </svg>
      );
    case 'sunflower':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <line x1="32" y1="36" x2="32" y2="58" stroke="#15803D" strokeWidth="4" strokeLinecap="round" />
          <ellipse cx="41" cy="49" rx="7" ry="4" transform="rotate(-25 41 49)" fill="#22C55E" />
          <g transform="translate(32,26)">
            {[0, 36, 72, 108, 144, 180, 216, 252, 288, 324].map((a) => (
              <ellipse
                key={a}
                cx="0"
                cy="-13"
                rx="4.2"
                ry="8"
                transform={`rotate(${a})`}
                fill="#F59E0B"
              />
            ))}
            <circle cx="0" cy="0" r="8.5" fill="#78350F" />
            <circle cx="0" cy="0" r="5" fill="#451A03" />
          </g>
        </svg>
      );
    case 'sailboat':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <line x1="32" y1="10" x2="32" y2="44" stroke="#475569" strokeWidth="2.4" />
          <polygon points="32,12 15,41 32,41" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
          <polygon points="34,15 49,41 34,41" fill="#F97316" />
          <path d="M13 44 H51 L45 52 H19 Z" fill="#1E3A8A" />
          <path d="M8 55 Q18 51 28 55 T48 55 T58 55" stroke="#0284C7" strokeWidth="2.6" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'butterfly':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <ellipse cx="20" cy="26" rx="13" ry="11" transform="rotate(-20 20 26)" fill="#F97316" stroke="#1E293B" strokeWidth="2" />
          <ellipse cx="44" cy="26" rx="13" ry="11" transform="rotate(20 44 26)" fill="#F97316" stroke="#1E293B" strokeWidth="2" />
          <ellipse cx="22" cy="42" rx="9" ry="8" transform="rotate(15 22 42)" fill="#FB923C" stroke="#1E293B" strokeWidth="2" />
          <ellipse cx="42" cy="42" rx="9" ry="8" transform="rotate(-15 42 42)" fill="#FB923C" stroke="#1E293B" strokeWidth="2" />
          <circle cx="17" cy="24" r="2.5" fill="#FFFDF7" />
          <circle cx="47" cy="24" r="2.5" fill="#FFFDF7" />
          <rect x="29.5" y="18" width="5" height="30" rx="2.5" fill="#1E293B" />
          <path d="M30 19 Q25 11 22 12 M34 19 Q39 11 42 12" stroke="#1E293B" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'owl':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <polygon points="18,13 26,20 17,26" fill="#78350F" />
          <polygon points="46,13 38,20 47,26" fill="#78350F" />
          <ellipse cx="32" cy="36" rx="17" ry="19" fill="#92400E" />
          <ellipse cx="32" cy="42" rx="11" ry="11" fill="#FEF3C7" />
          <circle cx="25" cy="28" r="6" fill="#FFFFFF" stroke="#451A03" strokeWidth="1.5" />
          <circle cx="39" cy="28" r="6" fill="#FFFFFF" stroke="#451A03" strokeWidth="1.5" />
          <circle cx="25" cy="28" r="2.6" fill="#0F172A" />
          <circle cx="39" cy="28" r="2.6" fill="#0F172A" />
          <polygon points="29,33 35,33 32,38" fill="#F59E0B" />
        </svg>
      );
    case 'croissant':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <path d="M12 42 C12 24 22 17 32 17 C42 17 52 24 52 42 C46 46 42 41 39 38 C36 35 28 35 25 38 C22 41 18 46 12 42 Z" fill="#D97706" stroke="#92400E" strokeWidth="1.8" />
          <path d="M23 19 Q26 30 24 38 M41 19 Q38 30 40 38" stroke="#92400E" strokeWidth="1.8" fill="none" />
          <path d="M28 21 Q32 23 36 21" stroke="#FDE68A" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 'mushroom':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <rect x="25" y="34" width="14" height="20" rx="5" fill="#FEF3C7" stroke="#D6C4A8" strokeWidth="1.5" />
          <path d="M10 36 C10 18 22 11 32 11 C42 11 54 18 54 36 Z" fill="#DC2626" />
          <circle cx="22" cy="24" r="3.5" fill="#FFFFFF" />
          <circle cx="36" cy="20" r="4" fill="#FFFFFF" />
          <circle cx="44" cy="29" r="3" fill="#FFFFFF" />
          <circle cx="29" cy="30" r="2.4" fill="#FFFFFF" />
        </svg>
      );
    case 'saturn':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="32" cy="32" r="14" fill="#D97706" />
          <path d="M20 28 Q32 32 44 26" stroke="#FDE68A" strokeWidth="3" fill="none" />
          <ellipse cx="32" cy="32" rx="26" ry="8" transform="rotate(-22 32 32)" fill="none" stroke="#7C3AED" strokeWidth="4" />
          <circle cx="14" cy="14" r="2" fill="#F59E0B" />
          <circle cx="52" cy="49" r="1.8" fill="#6366F1" />
        </svg>
      );
    case 'cat':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <path d="M44 10 A10 10 0 1 0 54 22 A8 8 0 1 1 44 10 Z" fill="#FACC15" />
          <polygon points="18,16 25,24 18,29" fill="#1E293B" />
          <polygon points="40,16 33,24 40,29" fill="#1E293B" />
          <circle cx="29" cy="32" r="12" fill="#1E293B" />
          <ellipse cx="29" cy="48" rx="14" ry="9" fill="#1E293B" />
          <path d="M41 49 Q52 47 50 37" stroke="#1E293B" strokeWidth="4" fill="none" strokeLinecap="round" />
          <circle cx="24.5" cy="31" r="2.2" fill="#FDE047" />
          <circle cx="33.5" cy="31" r="2.2" fill="#FDE047" />
        </svg>
      );
    case 'compass':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="32" cy="34" r="20" fill="#B45309" />
          <circle cx="32" cy="34" r="16" fill="#FFFDF7" />
          <circle cx="32" cy="11" r="4" fill="none" stroke="#B45309" strokeWidth="2.5" />
          <polygon points="32,20 37,34 27,34" fill="#DC2626" />
          <polygon points="32,48 37,34 27,34" fill="#1E293B" />
          <circle cx="32" cy="34" r="2.5" fill="#FACC15" />
        </svg>
      );
    case 'cherries':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <path d="M22 42 Q26 20 35 14 Q39 24 43 44" stroke="#15803D" strokeWidth="2.6" fill="none" strokeLinecap="round" />
          <ellipse cx="42" cy="18" rx="8" ry="4.5" transform="rotate(-18 42 18)" fill="#22C55E" />
          <circle cx="22" cy="45" r="10" fill="#DC2626" />
          <circle cx="43" cy="47" r="10" fill="#B91C1C" />
          <circle cx="19" cy="42" r="2.5" fill="#FCA5A5" />
          <circle cx="40" cy="44" r="2.5" fill="#FCA5A5" />
        </svg>
      );
    case 'mountain':
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <circle cx="45" cy="18" r="6" fill="#F59E0B" />
          <polygon points="8,52 27,18 46,52" fill="#475569" />
          <polygon points="27,18 21,29 27,26 33,29" fill="#FFFFFF" />
          <polygon points="26,52 43,25 58,52" fill="#334155" />
          <polygon points="43,25 38,34 43,31 48,34" fill="#FFFFFF" />
        </svg>
      );
    case 'crown':
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-full h-full">
          <path d="M12 46 L14 22 L25 33 L32 16 L39 33 L50 22 L52 46 Z" fill="#EAB308" stroke="#A16207" strokeWidth="1.8" />
          <rect x="12" y="44" width="40" height="7" rx="2" fill="#B91C1C" />
          <circle cx="32" cy="15" r="3" fill="#EAB308" />
          <circle cx="22" cy="47.5" r="2" fill="#FDE047" />
          <circle cx="32" cy="47.5" r="2.4" fill="#38BDF8" />
          <circle cx="42" cy="47.5" r="2" fill="#FDE047" />
        </svg>
      );
  }
}

interface MemoryCard {
  uid: number;
  motifIndex: number;
  matched: boolean;
}

interface MemoryState {
  size: MemorySize;
  cards: MemoryCard[];
  moves: number;
  combo: number;
  score: number;
  elapsedSec: number;
  won: boolean;
}

function createMemoryGame(size: MemorySize): MemoryState {
  const { pairs } = SIZE_CFG[size];
  const indices = Array.from({ length: ILLUSTRATIONS.length }, (_, i) => i);
  for (let i = indices.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }
  const chosen = indices.slice(0, pairs);
  const deck: MemoryCard[] = [...chosen, ...chosen].map((motifIndex, uid) => ({
    uid,
    motifIndex,
    matched: false,
  }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return { size, cards: deck, moves: 0, combo: 0, score: 0, elapsedSec: 0, won: false };
}

export function MemoryGame({ theme, soundEnabled, onOutcome }: RecreGameProps) {
  const [state, setState] = useState<MemoryState>(() => {
    const saved = loadSavedGame<MemoryState>('memory');
    return saved && saved.cards?.length > 0 && !saved.won ? saved : createMemoryGame('4x4');
  });
  const [flipped, setFlipped] = useState<number[]>([]);
  const lockRef = useRef(false);
  const reportedRef = useRef(state.won);

  useEffect(() => {
    if (!state.won && state.moves > 0) saveGameState('memory', state);
    else if (state.won) clearSavedGame('memory');
  }, [state]);

  useEffect(() => {
    if (state.won) return;
    const id = window.setInterval(() => {
      setState((prev) => (prev.won ? prev : { ...prev, elapsedSec: prev.elapsedSec + 1 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.won]);

  const handleRestart = (size: MemorySize = state.size) => {
    clearSavedGame('memory');
    lockRef.current = false;
    reportedRef.current = false;
    setFlipped([]);
    setState(createMemoryGame(size));
    playRecreSfx('card', soundEnabled);
  };

  const handleFlip = (index: number) => {
    if (lockRef.current || state.won) return;
    if (state.cards[index].matched || flipped.includes(index)) return;

    playRecreSfx('card', soundEnabled);
    const nextFlipped = [...flipped, index];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      lockRef.current = true;
      const [a, b] = nextFlipped;
      const isMatch = state.cards[a].motifIndex === state.cards[b].motifIndex;

      window.setTimeout(() => {
        setState((curr) => {
          const cards = curr.cards.map((c, idx) =>
            isMatch && (idx === a || idx === b) ? { ...c, matched: true } : c,
          );
          const nextCombo = isMatch ? curr.combo + 1 : 0;
          const nextScore = isMatch
            ? curr.score + 100 + curr.combo * 35
            : Math.max(0, curr.score - 10);
          const won = cards.every((c) => c.matched);

          if (won && !reportedRef.current) {
            reportedRef.current = true;
            playRecreSfx('win', soundEnabled);
            onOutcome({ won: true, score: nextScore, timeSec: Math.max(1, curr.elapsedSec) });
          } else if (isMatch) {
            playRecreSfx('merge', soundEnabled);
          }

          return {
            ...curr,
            cards,
            moves: curr.moves + 1,
            combo: nextCombo,
            score: nextScore,
            won,
          };
        });
        setFlipped([]);
        lockRef.current = false;
      }, isMatch ? 380 : 760);
    }
  };

  const cfg = SIZE_CFG[state.size];
  const matchedPairs = state.cards.filter((c) => c.matched).length / 2;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
          <span className="text-[var(--sk-muted)]">
            Paires :{' '}
            <strong className="text-[var(--sk-ink)]">
              {matchedPairs} / {cfg.pairs}
            </strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Coups : <strong className="text-[var(--sk-ink)]">{state.moves}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Score : <strong className="text-[var(--sk-ink)]">{state.score}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Temps : <strong className="text-[var(--sk-ink)]">{formatElapsed(state.elapsedSec)}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            {(['4x4', '6x4', '6x6'] as MemorySize[]).map((sz) => (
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
                {SIZE_CFG[sz].label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleRestart(state.size)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Mélanger</span>
          </button>
        </div>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-5 sm:p-7 flex flex-col items-center gap-4 ${theme.boardClass}`}
      >
        <div
          className="grid gap-2.5 sm:gap-3 w-full max-w-[560px] select-none"
          style={{ gridTemplateColumns: `repeat(${cfg.cols}, minmax(0, 1fr))` }}
        >
          {state.cards.map((card, index) => {
            const revealed = card.matched || flipped.includes(index);
            const art = ILLUSTRATIONS[card.motifIndex % ILLUSTRATIONS.length];
            return (
              <button
                key={card.uid}
                type="button"
                onClick={() => handleFlip(index)}
                aria-label={revealed ? art.label : `Carte ${index + 1}`}
                style={revealed ? { backgroundColor: art.bg } : undefined}
                className={`aspect-square rounded-xl border-2 p-1.5 flex flex-col items-center justify-center transition-all duration-150 cursor-pointer overflow-hidden ${
                  card.matched
                    ? 'border-emerald-400 scale-[0.97] shadow-sm'
                    : revealed
                      ? 'border-amber-400 shadow-lg -translate-y-0.5'
                      : 'bg-[#FDFBF6] border-[#D8CCB7] hover:border-amber-300 shadow-md active:scale-95'
                }`}
              >
                {revealed ? (
                  <>
                    <div className="flex-1 w-full min-h-0 flex items-center justify-center">
                      <IllustratedMotif id={art.id} />
                    </div>
                    {state.size !== '6x6' && (
                      <span className="text-[10px] font-bold text-[#332E28] leading-none pt-0.5 truncate max-w-full hidden sm:block">
                        {art.label}
                      </span>
                    )}
                  </>
                ) : (
                  <div className="w-full h-full rounded-lg bg-gradient-to-br from-[#234366] to-[#132840] p-1 flex items-center justify-center">
                    <div className="w-full h-full rounded-[5px] border border-[#E5C585]/50 bg-[repeating-linear-gradient(45deg,rgba(229,197,133,0.12)_0,rgba(229,197,133,0.12)_3px,transparent_3px,transparent_7px)] flex items-center justify-center">
                      <div className="w-3.5 h-3.5 rotate-45 border border-[#E5C585]/60 bg-[#234366]" />
                    </div>
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {state.won && (
          <div className="px-4 py-3 rounded-xl bg-black/60 border border-white/20 text-white flex flex-wrap items-center gap-4 text-xs">
            <span className="font-bold">
              Toutes les paires trouvées en {state.moves} coups ({formatElapsed(state.elapsedSec)}) !
            </span>
            <button
              type="button"
              onClick={() => handleRestart(state.size)}
              className="px-3.5 py-1.5 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-white font-semibold cursor-pointer"
            >
              Rejouer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
