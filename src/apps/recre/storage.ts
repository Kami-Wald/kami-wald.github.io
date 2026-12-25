import {
  RECRE_GAMES,
  type RecreGameId,
  type RecreGameStat,
  type RecreSettings,
  type RecreStatsMap,
} from './types';

const SETTINGS_KEY = 'skouar:recre:settings:v1';
const STATS_KEY = 'skouar:recre:stats:v1';
const SAVE_PREFIX = 'skouar:recre:save:v1:';

export const DEFAULT_RECRE_SETTINGS: RecreSettings = {
  theme: 'felt',
  soundEnabled: true,
};

function createEmptyStats(): RecreStatsMap {
  const map = {} as RecreStatsMap;
  for (const g of RECRE_GAMES) {
    map[g.id] = { played: 0, won: 0, streak: 0, bestStreak: 0 };
  }
  return map;
}

export function loadRecreSettings(): RecreSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_RECRE_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<RecreSettings>;
    return {
      theme: parsed.theme ?? DEFAULT_RECRE_SETTINGS.theme,
      soundEnabled: parsed.soundEnabled ?? DEFAULT_RECRE_SETTINGS.soundEnabled,
    };
  } catch {
    return { ...DEFAULT_RECRE_SETTINGS };
  }
}

export function saveRecreSettings(settings: RecreSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadRecreStats(): RecreStatsMap {
  const base = createEmptyStats();
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<Record<RecreGameId, Partial<RecreGameStat>>>;
    for (const g of RECRE_GAMES) {
      const s = parsed[g.id];
      if (s) {
        base[g.id] = {
          played: s.played ?? 0,
          won: s.won ?? 0,
          streak: s.streak ?? 0,
          bestStreak: s.bestStreak ?? 0,
          bestScore: s.bestScore,
          bestTimeSec: s.bestTimeSec,
          lastPlayedAt: s.lastPlayedAt,
        };
      }
    }
  } catch {
    // Return defaults
  }
  return base;
}

export function saveRecreStats(stats: RecreStatsMap): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // Ignore
  }
}

export function applyGameOutcome(
  current: RecreStatsMap,
  gameId: RecreGameId,
  outcome: { won: boolean; score?: number; timeSec?: number },
): RecreStatsMap {
  const prev = current[gameId] ?? { played: 0, won: 0, streak: 0, bestStreak: 0 };
  const nextStreak = outcome.won ? prev.streak + 1 : 0;
  const nextBestScore =
    outcome.score !== undefined
      ? prev.bestScore !== undefined
        ? Math.max(prev.bestScore, outcome.score)
        : outcome.score
      : prev.bestScore;
  const nextBestTime =
    outcome.won && outcome.timeSec !== undefined && outcome.timeSec > 0
      ? prev.bestTimeSec !== undefined
        ? Math.min(prev.bestTimeSec, outcome.timeSec)
        : outcome.timeSec
      : prev.bestTimeSec;

  const updated: RecreStatsMap = {
    ...current,
    [gameId]: {
      played: prev.played + 1,
      won: prev.won + (outcome.won ? 1 : 0),
      streak: nextStreak,
      bestStreak: Math.max(prev.bestStreak, nextStreak),
      bestScore: nextBestScore,
      bestTimeSec: nextBestTime,
      lastPlayedAt: Date.now(),
    },
  };
  saveRecreStats(updated);
  return updated;
}

export function resetAllRecreStats(): RecreStatsMap {
  const empty = createEmptyStats();
  saveRecreStats(empty);
  return empty;
}

export function loadSavedGame<T>(gameId: RecreGameId): T | null {
  try {
    const raw = localStorage.getItem(`${SAVE_PREFIX}${gameId}`);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function saveGameState<T>(gameId: RecreGameId, state: T): void {
  try {
    localStorage.setItem(`${SAVE_PREFIX}${gameId}`, JSON.stringify(state));
  } catch {
    // Ignore
  }
}

export function clearSavedGame(gameId: RecreGameId): void {
  try {
    localStorage.removeItem(`${SAVE_PREFIX}${gameId}`);
  } catch {
    // Ignore
  }
}

export function hasSavedGame(gameId: RecreGameId): boolean {
  try {
    return localStorage.getItem(`${SAVE_PREFIX}${gameId}`) !== null;
  } catch {
    return false;
  }
}

export function formatElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}
