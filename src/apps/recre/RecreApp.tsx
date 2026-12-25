import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Blocks,
  Bomb,
  CircleDot,
  Clock,
  Crown,
  Gamepad2,
  Grid2x2,
  Grid3x3,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Spade,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { getAppById } from '../../core/registry';
import { BlockBlastGame } from './games/BlockBlastGame';
import { ChessGame } from './games/ChessGame';
import { Connect4Game } from './games/Connect4Game';
import { Game2048 } from './games/Game2048';
import { MahjongGame } from './games/MahjongGame';
import { MemoryGame } from './games/MemoryGame';
import { MinesweeperGame } from './games/MinesweeperGame';
import { NonogramGame } from './games/NonogramGame';
import { SolitaireGame } from './games/SolitaireGame';
import { SudokuGame } from './games/SudokuGame';
import { playRecreSfx } from './soundFx';
import {
  applyGameOutcome,
  formatElapsed,
  hasSavedGame,
  loadRecreSettings,
  loadRecreStats,
  resetAllRecreStats,
  saveRecreSettings,
} from './storage';
import {
  RECRE_GAMES,
  TABLE_THEMES,
  type RecreCategory,
  type RecreGameId,
  type RecreSettings,
  type RecreStatsMap,
  type TableThemeId,
} from './types';

const appManifest = getAppById('recre');

const BREAK_PRESETS_MIN = [5, 10, 15, 30] as const;

const CATEGORY_TABS: Array<{ id: RecreCategory; label: string }> = [
  { id: 'all', label: 'Tous (10)' },
  { id: 'cartes', label: 'Cartes & Tuiles' },
  { id: 'logique', label: 'Logique' },
  { id: 'arcade', label: 'Arcade & Blocs' },
];

function GameGlyph({ gameId, className }: { gameId: RecreGameId; className?: string }) {
  const cls = className ?? 'w-5 h-5';
  switch (gameId) {
    case 'solitaire':
      return <Spade className={cls} />;
    case 'mahjong':
      return <Layers className={cls} />;
    case '2048':
      return <Grid2x2 className={cls} />;
    case 'blockblast':
      return <Blocks className={cls} />;
    case 'chess':
      return <Crown className={cls} />;
    case 'sudoku':
      return <Grid3x3 className={cls} />;
    case 'minesweeper':
      return <Bomb className={cls} />;
    case 'nonogram':
      return <Sparkles className={cls} />;
    case 'memory':
      return <Gamepad2 className={cls} />;
    case 'connect4':
      return <CircleDot className={cls} />;
  }
}

export default function RecreApp() {
  const { activeSectionId, setActiveSectionId, recordRecent, notify } = useSuite();

  const [settings, setSettings] = useState<RecreSettings>(() => loadRecreSettings());
  const [stats, setStats] = useState<RecreStatsMap>(() => loadRecreStats());
  const [activeGameId, setActiveGameId] = useState<RecreGameId>('solitaire');
  const [categoryFilter, setCategoryFilter] = useState<RecreCategory>('all');
  const [confirmResetScores, setConfirmResetScores] = useState(false);

  // Minuteur « Pause raisonnable » (5, 10, 15, 30 min)
  const [timerRemainingSec, setTimerRemainingSec] = useState<number | null>(null);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerFinished, setTimerFinished] = useState(false);

  const section = activeSectionId || 'hub';
  const currentTheme = TABLE_THEMES[settings.theme] ?? TABLE_THEMES.felt;
  const activeMeta = useMemo(
    () => RECRE_GAMES.find((g) => g.id === activeGameId) ?? RECRE_GAMES[0],
    [activeGameId],
  );

  // Break timer countdown
  useEffect(() => {
    if (!timerRunning || timerRemainingSec === null) return;
    const id = window.setInterval(() => {
      setTimerRemainingSec((prev) => {
        if (prev === null) return null;
        if (prev <= 1) {
          setTimerRunning(false);
          setTimerFinished(true);
          playRecreSfx('chime', settings.soundEnabled);
          notify('Votre pause détente est arrivée à son terme.', 'info');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning, timerRemainingSec, settings.soundEnabled, notify]);

  const updateSettings = (patch: Partial<RecreSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      saveRecreSettings(next);
      return next;
    });
  };

  const startBreakTimer = (minutes: number) => {
    setTimerRemainingSec(minutes * 60);
    setTimerRunning(true);
    setTimerFinished(false);
    playRecreSfx('tap', settings.soundEnabled);
    notify(`Minuteur pause lancé pour ${minutes} minutes.`, 'info');
  };

  const stopBreakTimer = () => {
    setTimerRemainingSec(null);
    setTimerRunning(false);
    setTimerFinished(false);
  };

  const launchGame = useCallback(
    (gameId: RecreGameId) => {
      setActiveGameId(gameId);
      setActiveSectionId('play');
      const meta = RECRE_GAMES.find((g) => g.id === gameId);
      if (meta) {
        void recordRecent({
          id: `recre:${gameId}`,
          appId: 'recre',
          title: meta.name,
          subtitle: meta.categoryLabel,
        });
      }
    },
    [setActiveSectionId, recordRecent],
  );

  const handleOutcome = useCallback(
    (outcome: { won: boolean; score?: number; timeSec?: number }) => {
      setStats((curr) => applyGameOutcome(curr, activeGameId, outcome));
    },
    [activeGameId],
  );

  const visibleGames = useMemo(
    () =>
      categoryFilter === 'all'
        ? RECRE_GAMES
        : RECRE_GAMES.filter((g) => g.category === categoryFilter),
    [categoryFilter],
  );

  const totalPlayed = useMemo(
    () => Object.values(stats).reduce((sum, s) => sum + s.played, 0),
    [stats],
  );
  const totalWon = useMemo(
    () => Object.values(stats).reduce((sum, s) => sum + s.won, 0),
    [stats],
  );

  const renderActiveGame = () => {
    const commonProps = {
      theme: currentTheme,
      soundEnabled: settings.soundEnabled,
      onOutcome: handleOutcome,
      onNotify: notify,
    };
    switch (activeGameId) {
      case 'solitaire':
        return <SolitaireGame {...commonProps} />;
      case '2048':
        return <Game2048 {...commonProps} />;
      case 'minesweeper':
        return <MinesweeperGame {...commonProps} />;
      case 'sudoku':
        return <SudokuGame {...commonProps} />;
      case 'memory':
        return <MemoryGame {...commonProps} />;
      case 'connect4':
        return <Connect4Game {...commonProps} />;
      case 'chess':
        return <ChessGame {...commonProps} />;
      case 'mahjong':
        return <MahjongGame {...commonProps} />;
      case 'blockblast':
        return <BlockBlastGame {...commonProps} />;
      case 'nonogram':
        return <NonogramGame {...commonProps} />;
    }
  };

  return (
    <AppShell
      app={appManifest}
      contextTitle={
        section === 'play'
          ? activeMeta.name
          : section === 'scores'
            ? 'Meilleurs scores'
            : 'Tous les jeux'
      }
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => updateSettings({ soundEnabled: !settings.soundEnabled })}
            title={settings.soundEnabled ? 'Couper les sons doux' : 'Activer les sons doux'}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs text-[var(--sk-ink)] cursor-pointer whitespace-nowrap"
          >
            {settings.soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-[#C96A2B]" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-[var(--sk-muted)]" />
            )}
            <span className="hidden sm:inline">{settings.soundEnabled ? 'Son actif' : 'Muet'}</span>
          </button>
        </div>
      }
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Persistent Comfort Bar: Pause Timer + Tabletop Theme Selector */}
        <div className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          {/* Minuteur Pause Raisonnable */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--sk-ink)]">
              <Clock className="w-3.5 h-3.5 text-[#C96A2B]" />
              <span>Pause chrono :</span>
            </span>

            {timerRemainingSec === null ? (
              <div className="inline-flex flex-wrap items-center gap-1">
                {BREAK_PRESETS_MIN.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => startBreakTimer(min)}
                    className="px-2.5 py-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)] hover:border-[#C96A2B] hover:text-[#C96A2B] font-mono-tabular font-medium cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {min} min
                  </button>
                ))}
              </div>
            ) : (
              <div className="inline-flex items-center gap-2">
                <span
                  className={`font-mono-tabular text-sm font-bold ${
                    timerFinished ? 'text-[#C96A2B]' : 'text-[var(--sk-ink)]'
                  }`}
                >
                  {formatElapsed(timerRemainingSec)}
                </span>
                {!timerFinished && (
                  <button
                    type="button"
                    onClick={() => setTimerRunning((v) => !v)}
                    aria-label={timerRunning ? 'Mettre le minuteur en pause' : 'Reprendre le minuteur'}
                    className="p-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                  >
                    {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  </button>
                )}
                <button
                  type="button"
                  onClick={stopBreakTimer}
                  aria-label="Arrêter le minuteur"
                  className="p-1.5 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Tapis de jeu (4 ambiances) */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--sk-muted)]">Tapis :</span>
            <div className="inline-flex items-center gap-1.5">
              {(Object.keys(TABLE_THEMES) as TableThemeId[]).map((tid) => {
                const t = TABLE_THEMES[tid];
                const active = settings.theme === tid;
                return (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => updateSettings({ theme: tid })}
                    title={t.label}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'border-[#C96A2B] bg-[#C96A2B]/10 text-[var(--sk-ink)] font-semibold'
                        : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-3 h-3 rounded-full border border-black/20 shrink-0"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span className="hidden md:inline">{t.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Gentle Break-Finished Banner */}
        {timerFinished && (
          <div className="rounded-xl border border-[#C96A2B]/40 bg-[#C96A2B]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 text-[var(--sk-ink)]">
              <Bell className="w-4 h-4 text-[#C96A2B] shrink-0" />
              <span className="font-medium">
                Fin de la pause chrono — votre partie en cours reste sauvegardée automatiquement si
                vous voulez reprendre plus tard.
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => startBreakTimer(5)}
                className="px-3 py-1.5 rounded-lg border border-[#C96A2B] text-[#C96A2B] font-semibold cursor-pointer whitespace-nowrap"
              >
                +5 min
              </button>
              <button
                type="button"
                onClick={stopBreakTimer}
                className="px-3 py-1.5 rounded-lg bg-[#C96A2B] text-white font-semibold cursor-pointer whitespace-nowrap"
              >
                Fermer
              </button>
            </div>
          </div>
        )}

        {/* VIEW 1: HUB DES 10 JEUX */}
        {section === 'hub' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[var(--sk-ink)]">
                  Espace détente · 10 mini-jeux hors ligne
                </h1>
                <p className="text-xs text-[var(--sk-muted)] mt-1">
                  Zéro pub, reprise automatique exacte et records enregistrés uniquement sur cet
                  appareil.
                </p>
              </div>

              <div className="inline-flex flex-wrap p-1 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface-muted)] text-xs">
                {CATEGORY_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer transition-colors whitespace-nowrap ${
                      categoryFilter === tab.id
                        ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-sm'
                        : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleGames.map((game) => {
                const st = stats[game.id];
                const saved = hasSavedGame(game.id);
                const recordSummary =
                  game.scoreUnit === 'seconds' && st.bestTimeSec
                    ? `Record ${formatElapsed(st.bestTimeSec)}`
                    : game.scoreUnit === 'points' && st.bestScore
                      ? `Record ${st.bestScore} pts`
                      : st.won > 0
                        ? `${st.won} victoire${st.won > 1 ? 's' : ''}`
                        : null;

                return (
                  <button
                    key={game.id}
                    type="button"
                    onClick={() => launchGame(game.id)}
                    className="group rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)] p-5 text-left flex flex-col justify-between gap-4 transition-all hover:-translate-y-0.5 hover:shadow-md cursor-pointer"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div
                          className="w-10 h-10 rounded-xl flex items-center justify-center text-white shrink-0"
                          style={{ backgroundColor: game.accent }}
                        >
                          <GameGlyph gameId={game.id} className="w-5 h-5" />
                        </div>
                        <span className="text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                          {game.durationHint}
                        </span>
                      </div>

                      <div>
                        <h2 className="text-base font-bold text-[var(--sk-ink)] group-hover:text-[#C96A2B] transition-colors">
                          {game.name}
                        </h2>
                        <p className="text-xs text-[var(--sk-muted)] leading-relaxed mt-1">
                          {game.tagline}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[var(--sk-border)] flex items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--sk-muted)] truncate">
                        {saved
                          ? 'Partie en cours'
                          : recordSummary ?? game.categoryLabel}
                      </span>
                      <span className="font-semibold text-[#C96A2B] shrink-0">
                        {saved ? 'Reprendre' : 'Jouer'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 2: ACTIVE GAME ARENA */}
        {section === 'play' && (
          <div className="space-y-4">
            {/* Compact Game Switcher Strip */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setActiveSectionId('hub')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs font-medium cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Tous les jeux</span>
                </button>
                <div className="flex items-center gap-2">
                  <span
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                    style={{ backgroundColor: activeMeta.accent }}
                  >
                    <GameGlyph gameId={activeMeta.id} className="w-4 h-4" />
                  </span>
                  <h1 className="text-lg font-bold text-[var(--sk-ink)]">{activeMeta.name}</h1>
                </div>
              </div>

              <select
                aria-label="Changer rapidement de jeu"
                value={activeGameId}
                onChange={(e) => launchGame(e.target.value as RecreGameId)}
                className="h-8 px-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs font-medium text-[var(--sk-ink)] cursor-pointer"
              >
                {RECRE_GAMES.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} · {g.categoryLabel}
                  </option>
                ))}
              </select>
            </div>

            {renderActiveGame()}
          </div>
        )}

        {/* VIEW 3: CARNET DE RECORDS LOCAUX */}
        {section === 'scores' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h1 className="text-xl font-bold tracking-tight text-[var(--sk-ink)] flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-[#C96A2B]" />
                  <span>Carnet de records locaux</span>
                </h1>
                <p className="text-xs text-[var(--sk-muted)] mt-1 font-mono-tabular">
                  {totalPlayed} partie{totalPlayed > 1 ? 's' : ''} terminée
                  {totalPlayed > 1 ? 's' : ''} · {totalWon} victoire{totalWon > 1 ? 's' : ''}
                </p>
              </div>

              {!confirmResetScores ? (
                <button
                  type="button"
                  onClick={() => setConfirmResetScores(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] text-xs text-[var(--sk-muted)] cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Réinitialiser les records</span>
                </button>
              ) : (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-[var(--sk-muted)]">Effacer tous les scores ?</span>
                  <button
                    type="button"
                    onClick={() => {
                      setStats(resetAllRecreStats());
                      setConfirmResetScores(false);
                      notify('Records locaux remis à zéro.', 'info');
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-semibold cursor-pointer"
                  >
                    Confirmer
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetScores(false)}
                    className="px-3 py-1.5 rounded-lg border border-[var(--sk-border)] cursor-pointer"
                  >
                    Annuler
                  </button>
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--sk-border)] text-[var(--sk-muted)]">
                    <th className="py-3 px-4 font-semibold">Jeu</th>
                    <th className="py-3 px-4 font-semibold text-right">Parties</th>
                    <th className="py-3 px-4 font-semibold text-right">Victoires</th>
                    <th className="py-3 px-4 font-semibold text-right">Meilleure série</th>
                    <th className="py-3 px-4 font-semibold text-right">Meilleur score / temps</th>
                    <th className="py-3 px-4 font-semibold text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--sk-border)]">
                  {RECRE_GAMES.map((game) => {
                    const s = stats[game.id];
                    const bestText =
                      game.scoreUnit === 'seconds'
                        ? s.bestTimeSec
                          ? formatElapsed(s.bestTimeSec)
                          : '—'
                        : game.scoreUnit === 'points'
                          ? s.bestScore !== undefined
                            ? `${s.bestScore} pts`
                            : '—'
                          : s.won > 0
                            ? `${s.won} gagnée${s.won > 1 ? 's' : ''}`
                            : '—';

                    return (
                      <tr
                        key={game.id}
                        className="hover:bg-[var(--sk-surface-muted)]/60 transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                              style={{ backgroundColor: game.accent }}
                            >
                              <GameGlyph gameId={game.id} className="w-3.5 h-3.5" />
                            </span>
                            <div>
                              <span className="font-semibold text-[var(--sk-ink)] block">
                                {game.name}
                              </span>
                              <span className="text-[11px] text-[var(--sk-muted)]">
                                {game.categoryLabel}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[var(--sk-ink)]">
                          {s.played}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[var(--sk-ink)]">
                          {s.won}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular text-[var(--sk-ink)]">
                          {s.bestStreak}
                        </td>
                        <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-[var(--sk-ink)]">
                          {bestText}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => launchGame(game.id)}
                            className="text-[#C96A2B] hover:underline font-semibold cursor-pointer"
                          >
                            Jouer
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
