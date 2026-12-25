import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Flag,
  ListOrdered,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  Timer,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import { cockpitAudio } from './audioEngine';
import { makeCockpitId } from './storage';
import type {
  CockpitSequence,
  CockpitTask,
  SoundMixerState,
} from './types';

type FocusMode = 'pomodoro' | 'countdown' | 'stopwatch' | 'breathing' | 'sequence';

interface FocusAndSoundPanelProps {
  tasks: CockpitTask[];
  sequences: CockpitSequence[];
  workMin: number;
  breakMin: number;
  chimeEnabled: boolean;
  soundState: SoundMixerState;
  autoStartPomodoroSignal?: number;
  onUpdateTimerPrefs: (patch: {
    pomodoroWorkMin?: number;
    pomodoroBreakMin?: number;
    chimeEnabled?: boolean;
  }) => void;
  onUpdateSound: (patch: Partial<SoundMixerState>) => void;
  onLogFocusSession: (minutes: number, mode: 'pomodoro' | 'countdown' | 'sequence', taskTitle?: string) => void;
  onSaveSequence: (seq: CockpitSequence) => void;
  onDeleteSequence: (id: string) => void;
  onNotify: (msg: string) => void;
}

const BREATHING_PATTERNS = {
  coherence: {
    label: 'Cohérence 5-5',
    phases: [
      { label: 'Inspirez doucement', seconds: 5, scale: 1 },
      { label: 'Expirez lentement', seconds: 5, scale: 0.56 },
    ],
  },
  box: {
    label: 'Carré 4-4-4-4',
    phases: [
      { label: 'Inspirez', seconds: 4, scale: 1 },
      { label: 'Maintenez', seconds: 4, scale: 1 },
      { label: 'Expirez', seconds: 4, scale: 0.56 },
      { label: 'Poumons vides', seconds: 4, scale: 0.56 },
    ],
  },
  relax: {
    label: 'Détente 4-7-8',
    phases: [
      { label: 'Inspirez', seconds: 4, scale: 1 },
      { label: 'Retenez', seconds: 7, scale: 1 },
      { label: 'Expirez longuement', seconds: 8, scale: 0.56 },
    ],
  },
} as const;

type BreathingId = keyof typeof BREATHING_PATTERNS;

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function FocusAndSoundPanel({
  tasks,
  sequences,
  workMin,
  breakMin,
  chimeEnabled,
  soundState,
  autoStartPomodoroSignal,
  onUpdateTimerPrefs,
  onUpdateSound,
  onLogFocusSession,
  onSaveSequence,
  onDeleteSequence,
  onNotify,
}: FocusAndSoundPanelProps) {
  const [mode, setMode] = useState<FocusMode>('pomodoro');

  // --- Pomodoro state ---
  const [pomoPhase, setPomoPhase] = useState<'work' | 'break'>('work');
  const [pomoRemaining, setPomoRemaining] = useState(workMin * 60);
  const [pomoRunning, setPomoRunning] = useState(false);
  const [linkedTaskId, setLinkedTaskId] = useState<string>('');

  // --- Countdown state ---
  const [cdMinutes, setCdMinutes] = useState(15);
  const [cdRemaining, setCdRemaining] = useState(15 * 60);
  const [cdRunning, setCdRunning] = useState(false);

  // --- Stopwatch state ---
  const [swElapsedMs, setSwElapsedMs] = useState(0);
  const [swRunning, setSwRunning] = useState(false);
  const [swLaps, setSwLaps] = useState<number[]>([]);
  const swStartRef = useRef<number>(0);

  // --- Breathing state ---
  const [breathId, setBreathId] = useState<BreathingId>('coherence');
  const [breathRunning, setBreathRunning] = useState(false);
  const [breathPhaseIdx, setBreathPhaseIdx] = useState(0);
  const [breathSecLeft, setBreathSecLeft] = useState<number>(
    BREATHING_PATTERNS.coherence.phases[0].seconds,
  );

  // --- Timed Sequence Runner state ---
  const [selectedSeqId, setSelectedSeqId] = useState<string>(sequences[0]?.id ?? '');
  const [seqStepIdx, setSeqStepIdx] = useState(0);
  const [seqRemaining, setSeqRemaining] = useState(0);
  const [seqRunning, setSeqRunning] = useState(false);
  const [creatingSeq, setCreatingSeq] = useState(false);
  const [newSeqName, setNewSeqName] = useState('');
  const [newSeqStepsText, setNewSeqStepsText] = useState(
    'Préparer le poste : 3\nAction principale : 10\nRangement final : 2',
  );

  const activeTasks = useMemo(() => tasks.filter((t) => t.status !== 'done'), [tasks]);
  const selectedSeq = useMemo(
    () => sequences.find((s) => s.id === selectedSeqId) ?? sequences[0] ?? null,
    [sequences, selectedSeqId],
  );

  // Keep Pomodoro idle duration synced with user prefs
  useEffect(() => {
    if (!pomoRunning) {
      setPomoRemaining((pomoPhase === 'work' ? workMin : breakMin) * 60);
    }
  }, [workMin, breakMin, pomoPhase, pomoRunning]);

  // Respond to Ctrl+K quick action "Démarrer un Pomodoro"
  useEffect(() => {
    if (!autoStartPomodoroSignal) return;
    setMode('pomodoro');
    setPomoPhase('work');
    setPomoRemaining(workMin * 60);
    setPomoRunning(true);
    if (soundState.syncWithPomodoro && !soundState.playing) {
      onUpdateSound({ playing: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoStartPomodoroSignal]);

  // Pomodoro tick
  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoRemaining((prev) => {
        if (prev <= 1) {
          if (chimeEnabled) cockpitAudio.playGentleChime();
          if (pomoPhase === 'work') {
            const linked = tasks.find((t) => t.id === linkedTaskId);
            onLogFocusSession(workMin, 'pomodoro', linked?.title);
            onNotify(`Session focus de ${workMin} min terminée ! Place à la pause.`);
            setPomoPhase('break');
            if (soundState.syncWithPomodoro && soundState.playing) {
              onUpdateSound({ playing: false });
            }
            return breakMin * 60;
          } else {
            onNotify('Pause terminée. Prêt pour la suite.');
            setPomoPhase('work');
            setPomoRunning(false);
            return workMin * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [
    pomoRunning,
    pomoPhase,
    workMin,
    breakMin,
    chimeEnabled,
    linkedTaskId,
    tasks,
    soundState.syncWithPomodoro,
    soundState.playing,
    onLogFocusSession,
    onNotify,
    onUpdateSound,
  ]);

  // Countdown tick
  useEffect(() => {
    if (!cdRunning) return;
    const id = window.setInterval(() => {
      setCdRemaining((prev) => {
        if (prev <= 1) {
          setCdRunning(false);
          if (chimeEnabled) cockpitAudio.playGentleChime();
          onLogFocusSession(cdMinutes, 'countdown');
          onNotify(`Minuteur de ${cdMinutes} min terminé.`);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [cdRunning, cdMinutes, chimeEnabled, onLogFocusSession, onNotify]);

  // Stopwatch tick
  useEffect(() => {
    if (!swRunning) return;
    swStartRef.current = Date.now() - swElapsedMs;
    const id = window.setInterval(() => {
      setSwElapsedMs(Date.now() - swStartRef.current);
    }, 100);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swRunning]);

  // Breathing tick
  useEffect(() => {
    if (!breathRunning) return;
    const pattern = BREATHING_PATTERNS[breathId];
    const id = window.setInterval(() => {
      setBreathSecLeft((prev) => {
        if (prev <= 1) {
          const nextIdx = (breathPhaseIdx + 1) % pattern.phases.length;
          setBreathPhaseIdx(nextIdx);
          return pattern.phases[nextIdx].seconds;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathRunning, breathId, breathPhaseIdx]);

  // Sequence runner init when selecting a sequence
  useEffect(() => {
    if (!selectedSeq || seqRunning) return;
    setSeqStepIdx(0);
    setSeqRemaining((selectedSeq.steps[0]?.minutes ?? 1) * 60);
  }, [selectedSeq, seqRunning]);

  // Sequence runner tick
  useEffect(() => {
    if (!seqRunning || !selectedSeq) return;
    const id = window.setInterval(() => {
      setSeqRemaining((prev) => {
        if (prev <= 1) {
          if (chimeEnabled) cockpitAudio.playGentleChime();
          const nextIdx = seqStepIdx + 1;
          if (nextIdx < selectedSeq.steps.length) {
            setSeqStepIdx(nextIdx);
            return selectedSeq.steps[nextIdx].minutes * 60;
          }
          setSeqRunning(false);
          const totalMin = selectedSeq.steps.reduce((acc, s) => acc + s.minutes, 0);
          onLogFocusSession(totalMin, 'sequence', selectedSeq.name);
          onNotify(`Routine « ${selectedSeq.name} » terminée !`);
          setSeqStepIdx(0);
          return (selectedSeq.steps[0]?.minutes ?? 1) * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [seqRunning, selectedSeq, seqStepIdx, chimeEnabled, onLogFocusSession, onNotify]);

  const togglePomodoro = () => {
    const next = !pomoRunning;
    setPomoRunning(next);
    if (soundState.syncWithPomodoro) {
      onUpdateSound({ playing: next && pomoPhase === 'work' });
    }
  };

  const resetPomodoro = () => {
    setPomoRunning(false);
    setPomoPhase('work');
    setPomoRemaining(workMin * 60);
    if (soundState.syncWithPomodoro && soundState.playing) {
      onUpdateSound({ playing: false });
    }
  };

  const handleCreateSequence = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newSeqName.trim();
    if (!name) return;
    const steps = newSeqStepsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.split(':');
        const label = parts[0]?.trim() || 'Étape';
        const mins = Math.max(1, Math.min(90, Number.parseInt(parts[1] ?? '5', 10) || 5));
        return { id: makeCockpitId('step'), label, minutes: mins };
      });
    if (steps.length === 0) return;
    const created: CockpitSequence = { id: makeCockpitId('seq'), name, steps };
    onSaveSequence(created);
    setSelectedSeqId(created.id);
    setNewSeqName('');
    setCreatingSeq(false);
    onNotify(`Routine séquencée « ${created.name} » ajoutée.`);
  };

  const applySoundPreset = (preset: 'rainBrown' | 'deepBrown' | 'softAir') => {
    if (preset === 'rainBrown') {
      onUpdateSound({ playing: true, rain: 0.55, brown: 0.4, white: 0, pink: 0.1 });
    } else if (preset === 'deepBrown') {
      onUpdateSound({ playing: true, rain: 0, brown: 0.72, white: 0, pink: 0.15 });
    } else {
      onUpdateSound({ playing: true, rain: 0.2, brown: 0.1, white: 0.28, pink: 0.35 });
    }
  };

  const breathPattern = BREATHING_PATTERNS[breathId];
  const currentBreathPhase = breathPattern.phases[breathPhaseIdx] ?? breathPattern.phases[0];

  const pomoTotal = (pomoPhase === 'work' ? workMin : breakMin) * 60;
  const pomoProgress = pomoTotal > 0 ? ((pomoTotal - pomoRemaining) / pomoTotal) * 100 : 0;

  return (
    <div className="space-y-4">
      {/* Main Focus & Timers Card */}
      <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Timer className="w-4 h-4 text-[#B94A3E]" />
            <h2 className="text-sm font-semibold text-[var(--sk-ink)]">Focus & Minuteurs</h2>
          </div>
          <button
            type="button"
            onClick={() => onUpdateTimerPrefs({ chimeEnabled: !chimeEnabled })}
            title={chimeEnabled ? 'Désactiver le signal sonore' : 'Activer le signal sonore doux'}
            className="inline-flex items-center gap-1 text-xs text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            {chimeEnabled ? <Bell className="w-3.5 h-3.5 text-[#B94A3E]" /> : <BellOff className="w-3.5 h-3.5" />}
            <span>{chimeEnabled ? 'Bip doux' : 'Muet'}</span>
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
          {(
            [
              { id: 'pomodoro', label: 'Pomo' },
              { id: 'countdown', label: 'Minuteur' },
              { id: 'stopwatch', label: 'Chrono' },
              { id: 'breathing', label: 'Souffle' },
              { id: 'sequence', label: 'Séquence' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={`py-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                mode === tab.id
                  ? 'bg-[#B94A3E] text-white'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* MODE 1: POMODORO */}
        {mode === 'pomodoro' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between text-xs">
              <div className="inline-flex rounded-md border border-[var(--sk-border)] overflow-hidden">
                {(
                  [
                    { w: 25, b: 5, label: '25 / 5' },
                    { w: 50, b: 10, label: '50 / 10' },
                    { w: 15, b: 3, label: '15 / 3' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setPomoRunning(false);
                      setPomoPhase('work');
                      onUpdateTimerPrefs({ pomodoroWorkMin: p.w, pomodoroBreakMin: p.b });
                      setPomoRemaining(p.w * 60);
                    }}
                    className={`px-2.5 py-1 font-mono-tabular cursor-pointer ${
                      workMin === p.w && breakMin === p.b
                        ? 'bg-[#B94A3E]/12 text-[#B94A3E] font-semibold'
                        : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <span className="font-medium text-[var(--sk-muted)]">
                {pomoPhase === 'work' ? 'Session Focus' : 'Pause calme'}
              </span>
            </div>

            <div className="text-center py-3 space-y-2">
              <p className="text-4xl font-bold font-mono-tabular tracking-tight text-[var(--sk-ink)]">
                {formatClock(pomoRemaining)}
              </p>
              <div className="h-1.5 w-full rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
                <div
                  className="h-full bg-[#B94A3E] transition-all duration-500"
                  style={{ width: `${Math.min(100, Math.max(0, pomoProgress))}%` }}
                />
              </div>
            </div>

            <div>
              <select
                value={linkedTaskId}
                onChange={(e) => setLinkedTaskId(e.target.value)}
                aria-label="Associer une tâche au Pomodoro"
                className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
              >
                <option value="">Tâche associée (optionnel)…</option>
                {activeTasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={togglePomodoro}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
              >
                {pomoRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{pomoRunning ? 'Pause' : 'Démarrer'}</span>
              </button>
              <button
                type="button"
                onClick={resetPomodoro}
                className="p-2 rounded-lg border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                aria-label="Réinitialiser le Pomodoro"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* MODE 2: COUNTDOWN */}
        {mode === 'countdown' && (
          <div className="space-y-4">
            <div className="flex flex-wrap justify-center gap-1.5">
              {[5, 10, 15, 30, 45].map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setCdRunning(false);
                    setCdMinutes(m);
                    setCdRemaining(m * 60);
                  }}
                  className={`px-2.5 py-1 text-xs rounded-md border font-mono-tabular cursor-pointer ${
                    cdMinutes === m
                      ? 'border-[#B94A3E] bg-[#B94A3E]/10 text-[#B94A3E] font-semibold'
                      : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                  }`}
                >
                  {m} min
                </button>
              ))}
            </div>
            <p className="text-4xl font-bold font-mono-tabular text-center py-2 text-[var(--sk-ink)]">
              {formatClock(cdRemaining)}
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (cdRemaining === 0) setCdRemaining(cdMinutes * 60);
                  setCdRunning((r) => !r);
                }}
                className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
              >
                {cdRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{cdRunning ? 'Pause' : 'Lancer'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setCdRunning(false);
                  setCdRemaining(cdMinutes * 60);
                }}
                className="p-2 rounded-lg border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                aria-label="Réinitialiser le minuteur"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* MODE 3: STOPWATCH */}
        {mode === 'stopwatch' && (
          <div className="space-y-4">
            <p className="text-4xl font-bold font-mono-tabular text-center py-2 text-[var(--sk-ink)]">
              {formatClock(swElapsedMs / 1000)}
              <span className="text-xl text-[var(--sk-muted)]">
                .{Math.floor((swElapsedMs % 1000) / 100)}
              </span>
            </p>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setSwRunning((r) => !r)}
                className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
              >
                {swRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                <span>{swRunning ? 'Stop' : 'Démarrer'}</span>
              </button>
              <button
                type="button"
                disabled={!swRunning}
                onClick={() => setSwLaps((prev) => [swElapsedMs, ...prev])}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] disabled:opacity-40 cursor-pointer"
              >
                <Flag className="w-3.5 h-3.5" />
                Tour
              </button>
              <button
                type="button"
                onClick={() => {
                  setSwRunning(false);
                  setSwElapsedMs(0);
                  setSwLaps([]);
                }}
                className="p-2 rounded-lg border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                aria-label="Réinitialiser le chronomètre"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
            {swLaps.length > 0 && (
              <div className="max-h-28 overflow-y-auto divide-y divide-[var(--sk-border)] border-t border-[var(--sk-border)] pt-1 text-xs font-mono-tabular">
                {swLaps.map((ms, idx) => (
                  <div key={`${ms}-${idx}`} className="flex justify-between py-1 text-[var(--sk-muted)]">
                    <span>Tour {swLaps.length - idx}</span>
                    <span className="text-[var(--sk-ink)] font-medium">
                      {formatClock(ms / 1000)}.{Math.floor((ms % 1000) / 100)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* MODE 4: GUIDED BREATHING */}
        {mode === 'breathing' && (
          <div className="space-y-4 text-center">
            <div className="flex justify-center gap-1.5">
              {(Object.keys(BREATHING_PATTERNS) as BreathingId[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setBreathRunning(false);
                    setBreathId(id);
                    setBreathPhaseIdx(0);
                    setBreathSecLeft(BREATHING_PATTERNS[id].phases[0].seconds);
                  }}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer ${
                    breathId === id
                      ? 'border-[#176B5E] bg-[#176B5E]/10 text-[#176B5E]'
                      : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                  }`}
                >
                  {BREATHING_PATTERNS[id].label}
                </button>
              ))}
            </div>

            <div className="flex flex-col items-center justify-center py-2">
              <div className="relative w-32 h-32 flex items-center justify-center">
                <svg viewBox="0 0 120 120" className="w-32 h-32">
                  <circle
                    cx="60"
                    cy="60"
                    r="52"
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity={0.12}
                    strokeWidth="2"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={breathRunning ? 48 * currentBreathPhase.scale : 32}
                    fill="#176B5E"
                    fillOpacity={0.18}
                    stroke="#176B5E"
                    strokeWidth="2"
                    className="transition-all duration-1000 ease-in-out"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold font-mono-tabular text-[var(--sk-ink)]">
                    {breathSecLeft}
                  </span>
                  <span className="text-[11px] font-medium text-[#176B5E] mt-0.5">
                    {breathRunning ? currentBreathPhase.label : 'Prêt'}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setBreathRunning((r) => !r)}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-medium rounded-lg bg-[#176B5E] text-white hover:opacity-95 cursor-pointer"
            >
              <Wind className="w-4 h-4" />
              <span>{breathRunning ? 'Arrêter' : 'Respirer 1 minute'}</span>
            </button>
          </div>
        )}

        {/* MODE 5: TIMED ROUTINE SEQUENCES */}
        {mode === 'sequence' && (
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <select
                value={selectedSeq?.id ?? ''}
                onChange={(e) => {
                  setSeqRunning(false);
                  setSelectedSeqId(e.target.value);
                  setSeqStepIdx(0);
                }}
                className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]"
              >
                {sequences.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setCreatingSeq((v) => !v)}
                className="p-1.5 rounded-lg border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                title="Créer une nouvelle séquence"
              >
                <Plus className="w-4 h-4" />
              </button>
              {selectedSeq && sequences.length > 1 && (
                <button
                  type="button"
                  onClick={() => {
                    setSeqRunning(false);
                    onDeleteSequence(selectedSeq.id);
                  }}
                  className="p-1.5 rounded-lg border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                  title="Supprimer cette séquence"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>

            {creatingSeq ? (
              <form onSubmit={handleCreateSequence} className="space-y-2 p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
                <input
                  type="text"
                  required
                  value={newSeqName}
                  onChange={(e) => setNewSeqName(e.target.value)}
                  placeholder="Nom (ex. Rituel du soir 10 min)"
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                />
                <textarea
                  rows={3}
                  value={newSeqStepsText}
                  onChange={(e) => setNewSeqStepsText(e.target.value)}
                  placeholder="Une étape par ligne : Nom : minutes"
                  className="w-full px-2.5 py-1.5 text-xs rounded border border-[var(--sk-border)] bg-[var(--sk-surface)] font-mono"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreatingSeq(false)}
                    className="px-2.5 py-1 text-xs rounded border border-[var(--sk-border)] cursor-pointer"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 text-xs font-medium rounded bg-[#B94A3E] text-white cursor-pointer"
                  >
                    Enregistrer
                  </button>
                </div>
              </form>
            ) : selectedSeq ? (
              <div className="space-y-3">
                <div className="rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] p-3 text-center space-y-1">
                  <p className="text-[11px] uppercase tracking-wider text-[var(--sk-muted)]">
                    Étape {seqStepIdx + 1} / {selectedSeq.steps.length}
                  </p>
                  <p className="text-sm font-semibold text-[var(--sk-ink)]">
                    {selectedSeq.steps[seqStepIdx]?.label}
                  </p>
                  <p className="text-3xl font-bold font-mono-tabular text-[#B94A3E]">
                    {formatClock(seqRemaining)}
                  </p>
                </div>

                <ol className="space-y-1 text-xs">
                  {selectedSeq.steps.map((st, idx) => (
                    <li
                      key={st.id}
                      className={`flex items-center justify-between px-2.5 py-1.5 rounded-md ${
                        idx === seqStepIdx
                          ? 'bg-[#B94A3E]/10 text-[var(--sk-ink)] font-medium'
                          : idx < seqStepIdx
                            ? 'text-[var(--sk-muted)] line-through'
                            : 'text-[var(--sk-muted)]'
                      }`}
                    >
                      <span className="truncate">{st.label}</span>
                      <span className="font-mono-tabular shrink-0 ml-2">{st.minutes} min</span>
                    </li>
                  ))}
                </ol>

                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => setSeqRunning((r) => !r)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
                  >
                    {seqRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    <span>{seqRunning ? 'Pause' : 'Enchaîner'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = (seqStepIdx + 1) % selectedSeq.steps.length;
                      setSeqStepIdx(next);
                      setSeqRemaining(selectedSeq.steps[next].minutes * 60);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] cursor-pointer"
                    title="Passer à l’étape suivante"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Suivante
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSeqRunning(false);
                      setSeqStepIdx(0);
                      setSeqRemaining((selectedSeq.steps[0]?.minutes ?? 1) * 60);
                    }}
                    className="p-2 rounded-lg border border-[var(--sk-border)] text-[var(--sk-muted)] cursor-pointer"
                    aria-label="Recommencer la séquence"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[var(--sk-muted)] text-center py-3">
                <ListOrdered className="w-4 h-4 mx-auto mb-1" />
                Aucune séquence créée.
              </p>
            )}
          </div>
        )}
      </section>

      {/* Offline 4-Track Ambient Sound Mixer */}
      <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {soundState.playing ? (
              <Volume2 className="w-4 h-4 text-[#176B5E]" />
            ) : (
              <VolumeX className="w-4 h-4 text-[var(--sk-muted)]" />
            )}
            <div>
              <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                Ambiance sonore hors-ligne
              </h3>
              <p className="text-[11px] text-[var(--sk-muted)]">
                Synthétisée en direct · 4 pistes à doser
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onUpdateSound({ playing: !soundState.playing })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
              soundState.playing
                ? 'bg-[#176B5E] text-white'
                : 'border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            {soundState.playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{soundState.playing ? 'Actif' : 'Écouter'}</span>
          </button>
        </div>

        {/* Quick Presets */}
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => applySoundPreset('rainBrown')}
            className="px-2.5 py-1 text-[11px] rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[#176B5E] cursor-pointer"
          >
            Pluie & Bruit brun
          </button>
          <button
            type="button"
            onClick={() => applySoundPreset('deepBrown')}
            className="px-2.5 py-1 text-[11px] rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[#176B5E] cursor-pointer"
          >
            Focus profond
          </button>
          <button
            type="button"
            onClick={() => applySoundPreset('softAir')}
            className="px-2.5 py-1 text-[11px] rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[#176B5E] cursor-pointer"
          >
            Souffle léger
          </button>
        </div>

        {/* 4 Independent Track Sliders */}
        <div className="space-y-2.5 pt-1">
          {(
            [
              { key: 'rain', label: 'Pluie douce' },
              { key: 'brown', label: 'Bruit brun chaleureux' },
              { key: 'white', label: 'Bruit blanc (air)' },
              { key: 'pink', label: 'Bruit rose équilibré' },
            ] as const
          ).map((track) => (
            <div key={track.key} className="space-y-0.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[var(--sk-ink)]">{track.label}</span>
                <span className="font-mono-tabular text-[var(--sk-muted)]">
                  {Math.round(soundState[track.key] * 100)} %
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={soundState[track.key]}
                onChange={(e) =>
                  onUpdateSound({ [track.key]: Number.parseFloat(e.target.value) })
                }
                className="w-full h-1.5 accent-[#176B5E] cursor-pointer"
              />
            </div>
          ))}

          <div className="pt-2 border-t border-[var(--sk-border)] space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-[var(--sk-muted)]">Volume général</span>
              <span className="font-mono-tabular text-[var(--sk-muted)]">
                {Math.round(soundState.masterVolume * 100)} %
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={soundState.masterVolume}
              onChange={(e) =>
                onUpdateSound({ masterVolume: Number.parseFloat(e.target.value) })
              }
              className="w-full h-1.5 accent-[#176B5E] cursor-pointer"
            />

            <label className="flex items-center gap-2 text-xs text-[var(--sk-muted)] cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={soundState.syncWithPomodoro}
                onChange={(e) => onUpdateSound({ syncWithPomodoro: e.target.checked })}
                className="accent-[#176B5E]"
              />
              <span>Démarrer / couper automatiquement avec le Pomodoro</span>
            </label>
          </div>
        </div>
      </section>
    </div>
  );
}
