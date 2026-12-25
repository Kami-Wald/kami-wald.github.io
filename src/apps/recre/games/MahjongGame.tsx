import { useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, RotateCcw, Shuffle, Undo2 } from 'lucide-react';
import { playRecreSfx } from '../soundFx';
import { clearSavedGame, formatElapsed, loadSavedGame, saveGameState } from '../storage';
import type { RecreGameProps } from '../types';

type MahjongLayoutId = 'turtle' | 'pyramid' | 'bridge';

interface TileCoord {
  x: number;
  y: number;
  z: number;
}

interface MahjongTile extends TileCoord {
  id: number;
  kindId: string;
  removed: boolean;
}

interface MahjongState {
  layout: MahjongLayoutId;
  tiles: MahjongTile[];
  moves: number;
  elapsedSec: number;
  won: boolean;
}

type TileSuit = 'dots' | 'bamboo' | 'char' | 'wind' | 'dragon' | 'flower';

interface TileKind {
  id: string;
  suit: TileSuit;
  value: number; // 1-9 for dots/bam/char, 1-4 for wind/flower, 1-3 for dragon
  label: string;
  kanji?: string;
}

const TILE_KINDS: TileKind[] = [
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `dots-${i + 1}`,
    suit: 'dots' as const,
    value: i + 1,
    label: `${i + 1} Cercle${i > 0 ? 's' : ''}`,
  })),
  ...Array.from({ length: 9 }, (_, i) => ({
    id: `bam-${i + 1}`,
    suit: 'bamboo' as const,
    value: i + 1,
    label: i === 0 ? 'Oiseau Bambou' : `${i + 1} Bambous`,
  })),
  ...(['一', '二', '三', '四', '五', '六', '七', '八', '九'] as const).map((kanji, i) => ({
    id: `char-${i + 1}`,
    suit: 'char' as const,
    value: i + 1,
    label: `Caractère ${i + 1}`,
    kanji,
  })),
  { id: 'wind-1', suit: 'wind', value: 1, label: 'Vent d’Est', kanji: '東' },
  { id: 'wind-2', suit: 'wind', value: 2, label: 'Vent du Sud', kanji: '南' },
  { id: 'wind-3', suit: 'wind', value: 3, label: 'Vent d’Ouest', kanji: '西' },
  { id: 'wind-4', suit: 'wind', value: 4, label: 'Vent du Nord', kanji: '北' },
  { id: 'drag-1', suit: 'dragon', value: 1, label: 'Dragon Rouge', kanji: '中' },
  { id: 'drag-2', suit: 'dragon', value: 2, label: 'Dragon Vert', kanji: '發' },
  { id: 'drag-3', suit: 'dragon', value: 3, label: 'Dragon Blanc', kanji: '白' },
  { id: 'flw-1', suit: 'flower', value: 1, label: 'Fleur de Prunier' },
  { id: 'flw-2', suit: 'flower', value: 2, label: 'Soleil d’Été' },
  { id: 'flw-3', suit: 'flower', value: 3, label: 'Feuille d’Automne' },
  { id: 'flw-4', suit: 'flower', value: 4, label: 'Flocon d’Hiver' },
];

const KIND_BY_ID = new Map(TILE_KINDS.map((k) => [k.id, k]));

function buildLayoutCoords(layout: MahjongLayoutId): TileCoord[] {
  const coords: TileCoord[] = [];
  if (layout === 'turtle') {
    for (let row = 0; row < 6; row++) {
      const cols = row === 0 || row === 5 ? 6 : 8;
      const startX = row === 0 || row === 5 ? 4 : 2;
      for (let c = 0; c < cols; c++) {
        coords.push({ x: startX + c * 2, y: row * 2, z: 0 });
      }
    }
    coords.push({ x: 0, y: 5, z: 0 });
    coords.push({ x: 18, y: 5, z: 0 });
    for (let row = 1; row <= 4; row++) {
      for (let c = 0; c < 6; c++) {
        coords.push({ x: 4 + c * 2, y: row * 2, z: 1 });
      }
    }
    for (let row = 2; row <= 3; row++) {
      for (let c = 0; c < 4; c++) {
        coords.push({ x: 6 + c * 2, y: row * 2, z: 2 });
      }
    }
    coords.push({ x: 8, y: 5, z: 3 });
    coords.push({ x: 10, y: 5, z: 3 });
  } else if (layout === 'pyramid') {
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        coords.push({ x: 2 + c * 2, y: r * 2, z: 0 });
      }
    }
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        coords.push({ x: 4 + c * 2, y: 2 + r * 2, z: 1 });
      }
    }
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 2; c++) {
        coords.push({ x: 6 + c * 2, y: 4 + r * 2, z: 2 });
      }
    }
  } else {
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 8; c++) {
        coords.push({ x: 2 + c * 2, y: r * 2, z: 0 });
      }
    }
    for (let r = 1; r < 4; r++) {
      for (let c = 0; c < 6; c++) {
        coords.push({ x: 4 + c * 2, y: r * 2, z: 1 });
      }
    }
    for (let c = 0; c < 6; c++) {
      coords.push({ x: 4 + c * 2, y: 4, z: 2 });
    }
  }
  return coords;
}

function isTileFree(tile: TileCoord, activeTiles: TileCoord[]): boolean {
  let blockedLeft = false;
  let blockedRight = false;
  for (const other of activeTiles) {
    if (other === tile) continue;
    if (other.z === tile.z + 1 && Math.abs(other.x - tile.x) < 2 && Math.abs(other.y - tile.y) < 2) {
      return false;
    }
    if (other.z === tile.z && Math.abs(other.y - tile.y) < 2) {
      if (other.x === tile.x - 2) blockedLeft = true;
      if (other.x === tile.x + 2) blockedRight = true;
    }
  }
  return !(blockedLeft && blockedRight);
}

function dealMahjong(layout: MahjongLayoutId): MahjongState {
  const coords = buildLayoutCoords(layout);
  const pairCount = Math.floor(coords.length / 2);
  const kindsPool: string[] = [];
  for (let i = 0; i < pairCount; i++) {
    kindsPool.push(TILE_KINDS[i % TILE_KINDS.length].id);
  }
  for (let i = kindsPool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [kindsPool[i], kindsPool[j]] = [kindsPool[j], kindsPool[i]];
  }

  const remaining = coords.map((c, idx) => ({ ...c, idx }));
  const assignedKinds = new Array<string>(coords.length);
  let kCursor = 0;

  while (remaining.length >= 2) {
    const free = remaining.filter((t) => isTileFree(t, remaining));
    const pool = free.length >= 2 ? free : remaining;
    const i1 = Math.floor(Math.random() * pool.length);
    const t1 = pool[i1];
    const pool2 = pool.filter((item) => item.idx !== t1.idx);
    const t2 = pool2[Math.floor(Math.random() * pool2.length)];

    const kind = kindsPool[kCursor++] ?? TILE_KINDS[0].id;
    assignedKinds[t1.idx] = kind;
    assignedKinds[t2.idx] = kind;

    for (const target of [t1.idx, t2.idx]) {
      const pos = remaining.findIndex((item) => item.idx === target);
      if (pos >= 0) remaining.splice(pos, 1);
    }
  }

  const tiles: MahjongTile[] = coords.map((c, id) => ({
    ...c,
    id,
    kindId: assignedKinds[id] ?? TILE_KINDS[0].id,
    removed: false,
  }));

  return { layout, tiles, moves: 0, elapsedSec: 0, won: false };
}

const LAYOUT_LABELS: Record<MahjongLayoutId, string> = {
  turtle: 'Tortue (82)',
  pyramid: 'Pyramide (56)',
  bridge: 'Pont (64)',
};

function DotMedallion({ cx, cy, r, color }: { cx: number; cy: number; r: number; color: string }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={r} fill={color} />
      <circle cx={cx} cy={cy} r={r * 0.68} fill="none" stroke="#FFFDF7" strokeWidth="1.2" strokeDasharray="2 1.4" />
      <circle cx={cx} cy={cy} r={r * 0.28} fill="#FFFDF7" />
    </g>
  );
}

function BambooStalk({ x, y, h, color }: { x: number; y: number; h: number; color: string }) {
  return (
    <g>
      <rect x={x - 3} y={y} width="6" height={h} rx="3" fill={color} />
      <line x1={x - 3.5} y1={y + h * 0.5} x2={x + 3.5} y2={y + h * 0.5} stroke="#FFFDF7" strokeWidth="1.6" />
      <line x1={x} y1={y + 2} x2={x} y2={y + h - 2} stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
    </g>
  );
}

function MahjongTileArtwork({ kind }: { kind: TileKind }) {
  // 1. CIRCLES (DOTS 1-9): Colorful engraved concentric rings
  if (kind.suit === 'dots') {
    const v = kind.value;
    if (v === 1) {
      return (
        <svg viewBox="0 0 56 72" className="w-full h-full">
          <circle cx="28" cy="36" r="19" fill="#0F766E" />
          <circle cx="28" cy="36" r="15" fill="none" stroke="#FEF3C7" strokeWidth="2" strokeDasharray="3.5 2.5" />
          <circle cx="28" cy="36" r="10" fill="#DC2626" />
          <circle cx="28" cy="36" r="6" fill="none" stroke="#FFFDF7" strokeWidth="1.5" />
          <circle cx="28" cy="36" r="2.6" fill="#FDE047" />
        </svg>
      );
    }
    const presets: Record<number, Array<[number, number, number, string]>> = {
      2: [
        [28, 20, 10, '#15803D'],
        [28, 52, 10, '#1D4ED8'],
      ],
      3: [
        [16, 17, 8, '#1D4ED8'],
        [28, 36, 8, '#DC2626'],
        [40, 55, 8, '#15803D'],
      ],
      4: [
        [17, 20, 8.5, '#1D4ED8'],
        [39, 20, 8.5, '#15803D'],
        [17, 52, 8.5, '#15803D'],
        [39, 52, 8.5, '#1D4ED8'],
      ],
      5: [
        [16, 18, 7.5, '#1D4ED8'],
        [40, 18, 7.5, '#15803D'],
        [28, 36, 8, '#DC2626'],
        [16, 54, 7.5, '#15803D'],
        [40, 54, 7.5, '#1D4ED8'],
      ],
      6: [
        [18, 16, 7, '#15803D'],
        [38, 16, 7, '#15803D'],
        [18, 39, 7, '#DC2626'],
        [38, 39, 7, '#DC2626'],
        [18, 56, 7, '#DC2626'],
        [38, 56, 7, '#DC2626'],
      ],
      7: [
        [14, 15, 6, '#15803D'],
        [28, 21, 6, '#15803D'],
        [42, 27, 6, '#15803D'],
        [18, 43, 6.5, '#DC2626'],
        [38, 43, 6.5, '#DC2626'],
        [18, 58, 6.5, '#DC2626'],
        [38, 58, 6.5, '#DC2626'],
      ],
      8: [
        [18, 13, 6, '#1E3A8A'],
        [38, 13, 6, '#1E3A8A'],
        [18, 28, 6, '#1E3A8A'],
        [38, 28, 6, '#1E3A8A'],
        [18, 44, 6, '#1E3A8A'],
        [38, 44, 6, '#1E3A8A'],
        [18, 59, 6, '#1E3A8A'],
        [38, 59, 6, '#1E3A8A'],
      ],
      9: [
        [13, 15, 6, '#1D4ED8'],
        [28, 15, 6, '#1D4ED8'],
        [43, 15, 6, '#1D4ED8'],
        [13, 36, 6, '#DC2626'],
        [28, 36, 6, '#DC2626'],
        [43, 36, 6, '#DC2626'],
        [13, 57, 6, '#15803D'],
        [28, 57, 6, '#15803D'],
        [43, 57, 6, '#15803D'],
      ],
    };
    return (
      <svg viewBox="0 0 56 72" className="w-full h-full">
        {(presets[v] ?? []).map(([cx, cy, r, color], idx) => (
          <DotMedallion key={idx} cx={cx} cy={cy} r={r} color={color} />
        ))}
      </svg>
    );
  }

  // 2. BAMBOO (1 = Iconic Sparrow Bird, 2-9 = Carved multi-color stalks)
  if (kind.suit === 'bamboo') {
    const v = kind.value;
    if (v === 1) {
      return (
        <svg viewBox="0 0 56 72" className="w-full h-full">
          {/* Jade & crimson stylized Mahjong sparrow */}
          <path d="M12 56 Q28 48 44 58" stroke="#15803D" strokeWidth="3" fill="none" strokeLinecap="round" />
          <ellipse cx="29" cy="39" rx="12" ry="10" fill="#15803D" />
          <path d="M20 40 Q28 32 39 39 Q31 48 20 40 Z" fill="#DC2626" />
          <circle cx="22" cy="24" r="8" fill="#166534" />
          <circle cx="19.5" cy="22.5" r="1.8" fill="#FFFDF7" />
          <circle cx="19.2" cy="22.5" r="0.9" fill="#0F172A" />
          <path d="M14 24 L8 26 L14 28 Z" fill="#D97706" />
          <path d="M39 39 L49 32 L45 43 L49 48 L36 45 Z" fill="#0D9488" />
        </svg>
      );
    }
    const bamPresets: Record<number, Array<[number, number, number, string]>> = {
      2: [
        [28, 10, 22, '#1D4ED8'],
        [28, 40, 22, '#15803D'],
      ],
      3: [
        [28, 10, 22, '#1D4ED8'],
        [18, 40, 22, '#15803D'],
        [38, 40, 22, '#15803D'],
      ],
      4: [
        [18, 10, 22, '#1D4ED8'],
        [38, 10, 22, '#15803D'],
        [18, 40, 22, '#15803D'],
        [38, 40, 22, '#1D4ED8'],
      ],
      5: [
        [15, 10, 22, '#15803D'],
        [41, 10, 22, '#1D4ED8'],
        [28, 25, 22, '#DC2626'],
        [15, 40, 22, '#1D4ED8'],
        [41, 40, 22, '#15803D'],
      ],
      6: [
        [15, 10, 22, '#15803D'],
        [28, 10, 22, '#15803D'],
        [41, 10, 22, '#15803D'],
        [15, 40, 22, '#1D4ED8'],
        [28, 40, 22, '#1D4ED8'],
        [41, 40, 22, '#1D4ED8'],
      ],
      7: [
        [28, 6, 17, '#DC2626'],
        [15, 27, 17, '#15803D'],
        [28, 27, 17, '#1D4ED8'],
        [41, 27, 17, '#15803D'],
        [15, 48, 17, '#15803D'],
        [28, 48, 17, '#1D4ED8'],
        [41, 48, 17, '#15803D'],
      ],
      8: [
        [15, 8, 20, '#15803D'],
        [28, 8, 20, '#1D4ED8'],
        [41, 8, 20, '#15803D'],
        [21, 30, 12, '#DC2626'],
        [35, 30, 12, '#DC2626'],
        [15, 45, 20, '#1D4ED8'],
        [28, 45, 20, '#15803D'],
        [41, 45, 20, '#1D4ED8'],
      ],
      9: [
        [15, 7, 16, '#DC2626'],
        [28, 7, 16, '#1D4ED8'],
        [41, 7, 16, '#15803D'],
        [15, 28, 16, '#DC2626'],
        [28, 28, 16, '#1D4ED8'],
        [41, 28, 16, '#15803D'],
        [15, 49, 16, '#DC2626'],
        [28, 49, 16, '#1D4ED8'],
        [41, 49, 16, '#15803D'],
      ],
    };
    return (
      <svg viewBox="0 0 56 72" className="w-full h-full">
        {(bamPresets[v] ?? []).map(([x, y, h, color], idx) => (
          <BambooStalk key={idx} x={x} y={y} h={h} color={color} />
        ))}
      </svg>
    );
  }

  // 3. CHARACTERS (WAN 1–9): Dual-tone brush calligraphy with classic Wan seal
  if (kind.suit === 'char') {
    return (
      <svg viewBox="0 0 56 72" className="w-full h-full">
        <rect x="4" y="4" width="48" height="64" rx="5" fill="none" stroke="#B91C1C" strokeOpacity="0.22" strokeWidth="1" />
        <text
          x="28"
          y="30"
          textAnchor="middle"
          fontSize="24"
          fontWeight="800"
          fill="#1E293B"
          fontFamily="serif"
        >
          {kind.kanji}
        </text>
        <text
          x="28"
          y="58"
          textAnchor="middle"
          fontSize="24"
          fontWeight="800"
          fill="#B91C1C"
          fontFamily="serif"
        >
          萬
        </text>
      </svg>
    );
  }

  // 4. WINDS: Ornate circular indigo seal with compass accent
  if (kind.suit === 'wind') {
    const colors = ['#1E3A8A', '#0F766E', '#6D28D9', '#334155'];
    const c = colors[(kind.value - 1) % colors.length];
    return (
      <svg viewBox="0 0 56 72" className="w-full h-full">
        <circle cx="28" cy="36" r="21" fill={c} fillOpacity="0.1" stroke={c} strokeWidth="1.6" />
        <text
          x="28"
          y="46"
          textAnchor="middle"
          fontSize="28"
          fontWeight="800"
          fill={c}
          fontFamily="serif"
        >
          {kind.kanji}
        </text>
      </svg>
    );
  }

  // 5. DRAGONS: Vermilion Red, Jade Green, Carved Blue Frame for White Dragon
  if (kind.suit === 'dragon') {
    if (kind.value === 3) {
      return (
        <svg viewBox="0 0 56 72" className="w-full h-full">
          <rect
            x="9"
            y="10"
            width="38"
            height="52"
            rx="4"
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="3.5"
          />
          <rect
            x="14"
            y="15"
            width="28"
            height="42"
            rx="2"
            fill="none"
            stroke="#1D4ED8"
            strokeWidth="1.4"
            strokeDasharray="4 2.5"
          />
        </svg>
      );
    }
    const color = kind.value === 1 ? '#C81E1E' : '#15803D';
    return (
      <svg viewBox="0 0 56 72" className="w-full h-full">
        <rect x="6" y="7" width="44" height="58" rx="6" fill={color} fillOpacity="0.1" stroke={color} strokeWidth="1.6" />
        <text
          x="28"
          y="46"
          textAnchor="middle"
          fontSize="30"
          fontWeight="900"
          fill={color}
          fontFamily="serif"
        >
          {kind.kanji}
        </text>
      </svg>
    );
  }

  // 6. FLOWERS & SEASONS: Multi-color illustrated nature emblems
  return (
    <svg viewBox="0 0 56 72" className="w-full h-full">
      {kind.value === 1 && (
        /* Plum Blossom */
        <g transform="translate(28,36)">
          {[0, 72, 144, 216, 288].map((a) => (
            <circle
              key={a}
              cx={Math.cos((a * Math.PI) / 180) * 10}
              cy={Math.sin((a * Math.PI) / 180) * 10}
              r="7.5"
              fill="#EC4899"
            />
          ))}
          <circle cx="0" cy="0" r="5" fill="#FACC15" />
        </g>
      )}
      {kind.value === 2 && (
        /* Golden Summer Sun */
        <g transform="translate(28,36)">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
            <line
              key={a}
              x1={Math.cos((a * Math.PI) / 180) * 13}
              y1={Math.sin((a * Math.PI) / 180) * 13}
              x2={Math.cos((a * Math.PI) / 180) * 19}
              y2={Math.sin((a * Math.PI) / 180) * 19}
              stroke="#EA580C"
              strokeWidth="3"
              strokeLinecap="round"
            />
          ))}
          <circle cx="0" cy="0" r="10.5" fill="#F59E0B" />
          <circle cx="0" cy="0" r="6" fill="#FDE047" />
        </g>
      )}
      {kind.value === 3 && (
        /* Autumn Maple Leaf */
        <g>
          <path
            d="M28 14 L32 27 L44 24 L37 35 L46 42 L34 45 L35 53 L28 49 L21 53 L22 45 L10 42 L19 35 L12 24 L24 27 Z"
            fill="#C2410C"
          />
          <line x1="28" y1="48" x2="28" y2="61" stroke="#7C2D12" strokeWidth="2.5" strokeLinecap="round" />
        </g>
      )}
      {kind.value === 4 && (
        /* Winter Crystal Snowflake */
        <g transform="translate(28,36)" stroke="#0284C7" strokeWidth="2.4" strokeLinecap="round">
          {[0, 60, 120].map((a) => (
            <g key={a} transform={`rotate(${a})`}>
              <line x1="0" y1="-18" x2="0" y2="18" />
              <line x1="-4" y1="-12" x2="0" y2="-8" />
              <line x1="4" y1="-12" x2="0" y2="-8" />
              <line x1="-4" y1="12" x2="0" y2="8" />
              <line x1="4" y1="12" x2="0" y2="8" />
            </g>
          ))}
          <circle cx="0" cy="0" r="3.5" fill="#BAE6FD" stroke="#0284C7" strokeWidth="1.8" />
        </g>
      )}
    </svg>
  );
}

export function MahjongGame({ theme, soundEnabled, onOutcome, onNotify }: RecreGameProps) {
  const [state, setState] = useState<MahjongState>(() => {
    const saved = loadSavedGame<MahjongState>('mahjong');
    const valid =
      saved &&
      saved.tiles?.length > 0 &&
      !saved.won &&
      saved.tiles.every((t) => KIND_BY_ID.has(t.kindId));
    return valid ? saved : dealMahjong('pyramid');
  });
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hintIds, setHintIds] = useState<[number, number] | null>(null);
  const [history, setHistory] = useState<Array<[number, number]>>([]);
  const reportedRef = useRef(state.won);

  useEffect(() => {
    if (!state.won && state.moves > 0) saveGameState('mahjong', state);
    else if (state.won) clearSavedGame('mahjong');
  }, [state]);

  useEffect(() => {
    if (state.won) return;
    const id = window.setInterval(() => {
      setState((prev) => (prev.won ? prev : { ...prev, elapsedSec: prev.elapsedSec + 1 }));
    }, 1000);
    return () => window.clearInterval(id);
  }, [state.won]);

  const activeTiles = useMemo(() => state.tiles.filter((t) => !t.removed), [state.tiles]);

  const freeSet = useMemo(() => {
    const set = new Set<number>();
    for (const t of activeTiles) {
      if (isTileFree(t, activeTiles)) set.add(t.id);
    }
    return set;
  }, [activeTiles]);

  const availablePairs = useMemo(() => {
    const freeList = activeTiles.filter((t) => freeSet.has(t.id));
    const pairs: Array<[number, number]> = [];
    for (let i = 0; i < freeList.length; i++) {
      for (let j = i + 1; j < freeList.length; j++) {
        if (freeList[i].kindId === freeList[j].kindId) {
          pairs.push([freeList[i].id, freeList[j].id]);
        }
      }
    }
    return pairs;
  }, [activeTiles, freeSet]);

  const handleRestart = (layout: MahjongLayoutId = state.layout) => {
    clearSavedGame('mahjong');
    reportedRef.current = false;
    setSelectedId(null);
    setHintIds(null);
    setHistory([]);
    setState(dealMahjong(layout));
    playRecreSfx('card', soundEnabled);
  };

  const handleTileClick = (tile: MahjongTile) => {
    if (tile.removed || state.won) return;
    if (!freeSet.has(tile.id)) {
      playRecreSfx('tap', soundEnabled);
      return;
    }

    setHintIds(null);
    if (selectedId === tile.id) {
      setSelectedId(null);
      return;
    }
    if (selectedId === null) {
      setSelectedId(tile.id);
      playRecreSfx('tap', soundEnabled);
      return;
    }

    const first = state.tiles.find((t) => t.id === selectedId);
    if (first && first.kindId === tile.kindId) {
      const nextTiles = state.tiles.map((t) =>
        t.id === first.id || t.id === tile.id ? { ...t, removed: true } : t,
      );
      const won = nextTiles.every((t) => t.removed);
      setHistory((h) => [...h, [first.id, tile.id]]);
      setSelectedId(null);
      setState((prev) => ({
        ...prev,
        tiles: nextTiles,
        moves: prev.moves + 1,
        won,
      }));
      if (won && !reportedRef.current) {
        reportedRef.current = true;
        playRecreSfx('win', soundEnabled);
        onOutcome({ won: true, timeSec: Math.max(1, state.elapsedSec) });
      } else {
        playRecreSfx('merge', soundEnabled);
      }
    } else {
      setSelectedId(tile.id);
      playRecreSfx('tap', soundEnabled);
    }
  };

  const handleUndo = () => {
    if (history.length === 0) return;
    const [a, b] = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setSelectedId(null);
    setHintIds(null);
    setState((prev) => ({
      ...prev,
      tiles: prev.tiles.map((t) => (t.id === a || t.id === b ? { ...t, removed: false } : t)),
      won: false,
    }));
    playRecreSfx('tap', soundEnabled);
  };

  const handleHint = () => {
    if (availablePairs.length === 0) {
      onNotify('Aucune paire libre restante : cliquez sur « Mélanger » !', 'info');
      return;
    }
    setHintIds(availablePairs[0]);
    playRecreSfx('tap', soundEnabled);
  };

  const handleShuffleRemaining = () => {
    const alive = state.tiles.filter((t) => !t.removed);
    if (alive.length < 2) return;
    const kinds = alive.map((t) => t.kindId);
    for (let i = kinds.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [kinds[i], kinds[j]] = [kinds[j], kinds[i]];
    }
    let idx = 0;
    const nextTiles = state.tiles.map((t) => (t.removed ? t : { ...t, kindId: kinds[idx++] }));
    setSelectedId(null);
    setHintIds(null);
    setState((prev) => ({ ...prev, tiles: nextTiles }));
    playRecreSfx('card', soundEnabled);
    onNotify('Tuiles restantes mélangées.', 'info');
  };

  const maxX = Math.max(...state.tiles.map((t) => t.x)) + 2;
  const maxY = Math.max(...state.tiles.map((t) => t.y)) + 2;
  const unitW = 31;
  const unitH = 39;
  const boardW = maxX * unitW + 28;
  const boardH = maxY * unitH + 28;

  const orderedTiles = [...activeTiles].sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4 text-xs font-mono-tabular">
          <span className="text-[var(--sk-muted)]">
            Tuiles : <strong className="text-[var(--sk-ink)]">{activeTiles.length}</strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Paires libres :{' '}
            <strong
              className={
                availablePairs.length === 0 && !state.won ? 'text-red-500' : 'text-[var(--sk-ink)]'
              }
            >
              {availablePairs.length}
            </strong>
          </span>
          <span className="text-[var(--sk-muted)]">
            Temps : <strong className="text-[var(--sk-ink)]">{formatElapsed(state.elapsedSec)}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex p-0.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)]">
            {(['pyramid', 'bridge', 'turtle'] as MahjongLayoutId[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => handleRestart(l)}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer whitespace-nowrap ${
                  state.layout === l
                    ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                    : 'text-[var(--sk-muted)]'
                }`}
              >
                {LAYOUT_LABELS[l]}
              </button>
            ))}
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
            onClick={handleShuffleRemaining}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            <span>Mélanger</span>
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
            onClick={() => handleRestart(state.layout)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Rejouer</span>
          </button>
        </div>
      </div>

      <div
        style={theme.boardStyle}
        className={`rounded-2xl p-4 sm:p-6 overflow-x-auto ${theme.boardClass}`}
      >
        <div
          className="relative mx-auto select-none"
          style={{ width: `${boardW}px`, height: `${boardH}px` }}
        >
          {orderedTiles.map((tile) => {
            const kind = KIND_BY_ID.get(tile.kindId) ?? TILE_KINDS[0];
            const isFree = freeSet.has(tile.id);
            const isSel = selectedId === tile.id;
            const isHint = hintIds?.includes(tile.id);

            const left = tile.x * unitW + 14 - tile.z * 5;
            const top = tile.y * unitH + 14 - tile.z * 5;

            return (
              <button
                key={tile.id}
                type="button"
                title={kind.label}
                onClick={() => handleTileClick(tile)}
                style={{
                  left: `${left}px`,
                  top: `${top}px`,
                  width: `${unitW * 2 - 2}px`,
                  height: `${unitH * 2 - 2}px`,
                  zIndex: tile.z * 20 + Math.floor(tile.y),
                }}
                className={`absolute rounded-lg border transition-all p-1 flex items-center justify-center ${
                  isSel
                    ? 'bg-[#FFFDF5] border-amber-500 ring-3 ring-amber-400 -translate-y-1 shadow-[4px_6px_0_#9A5B13,0_12px_18px_rgba(0,0,0,0.45)] cursor-pointer'
                    : isHint
                      ? 'bg-[#ECFDF5] border-emerald-500 ring-3 ring-emerald-400 shadow-[4px_5px_0_#065F46] cursor-pointer'
                      : isFree
                        ? 'bg-gradient-to-b from-[#FFFEF9] to-[#F3E9D4] border-[#D8CBB0] hover:-translate-y-0.5 shadow-[4px_5px_0_#1D543D,0_7px_12px_rgba(0,0,0,0.34)] cursor-pointer'
                        : 'bg-[#D8CFC0] border-[#B6AC9A] opacity-85 shadow-[3px_4px_0_#173B2C] cursor-not-allowed'
                }`}
              >
                <MahjongTileArtwork kind={kind} />
              </button>
            );
          })}

          {state.won && (
            <div className="absolute inset-0 z-50 rounded-xl bg-black/65 backdrop-blur-[2px] flex flex-col items-center justify-center gap-3 text-white p-6 text-center">
              <p className="text-lg font-bold">Plateau entièrement vidé !</p>
              <p className="text-xs text-white/80 font-mono-tabular">
                Temps : {formatElapsed(state.elapsedSec)} · {state.moves} paires retirées
              </p>
              <button
                type="button"
                onClick={() => handleRestart(state.layout)}
                className="px-4 py-2 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] text-xs font-semibold cursor-pointer"
              >
                Nouvelle partie
              </button>
            </div>
          )}
        </div>

        {!state.won && availablePairs.length === 0 && (
          <div className="mt-4 max-w-md mx-auto p-3.5 rounded-xl bg-black/60 border border-white/15 text-white flex flex-wrap items-center justify-between gap-3 text-xs">
            <span>Plus aucune paire libre sur ce tour.</span>
            <button
              type="button"
              onClick={handleShuffleRemaining}
              className="px-3 py-1.5 rounded-lg bg-[#C96A2B] hover:bg-[#B25A20] font-semibold cursor-pointer"
            >
              Mélanger les tuiles restantes
            </button>
          </div>
        )}
      </div>

      <p className="text-xs text-[var(--sk-muted)]">
        Associez 2 tuiles au motif identique lorsqu’elles sont libres (rien dessus et au moins un
        côté dégagé).
      </p>
    </div>
  );
}
