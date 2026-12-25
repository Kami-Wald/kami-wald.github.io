import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  CheckSquare,
  Inbox,
  Pause,
  Play,
  RotateCcw,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { cockpitAudio } from './audioEngine';
import type { CockpitTask, SoundMixerState } from './types';

interface TunnelModeOverlayProps {
  task: CockpitTask;
  workMin: number;
  chimeEnabled: boolean;
  soundState: SoundMixerState;
  onUpdateSound: (patch: Partial<SoundMixerState>) => void;
  onToggleSubtask: (taskId: string, subtaskId: string) => void;
  onCompleteTask: (taskId: string) => void;
  onCaptureDistraction: (text: string) => void;
  onLogFocusSession: (minutes: number, mode: 'pomodoro' | 'countdown', taskTitle?: string) => void;
  onClose: () => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function TunnelModeOverlay({
  task,
  workMin,
  chimeEnabled,
  soundState,
  onUpdateSound,
  onToggleSubtask,
  onCompleteTask,
  onCaptureDistraction,
  onLogFocusSession,
  onClose,
}: TunnelModeOverlayProps) {
  const initialMin = task.durationMin > 0 && task.durationMin <= 60 ? task.durationMin : workMin;
  const [selectedMin, setSelectedMin] = useState(initialMin);
  const [remaining, setRemaining] = useState(initialMin * 60);
  const [running, setRunning] = useState(false);

  const [distraction, setDistraction] = useState('');
  const [capturedToast, setCapturedToast] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemaining((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (chimeEnabled) cockpitAudio.playGentleChime();
          onLogFocusSession(selectedMin, 'pomodoro', task.title);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, selectedMin, chimeEnabled, task.title, onLogFocusSession]);

  const handleCapture = (e: React.FormEvent) => {
    e.preventDefault();
    const text = distraction.trim();
    if (!text) return;
    onCaptureDistraction(text);
    setDistraction('');
    setCapturedToast(true);
    window.setTimeout(() => setCapturedToast(false), 2000);
  };

  const progress =
    selectedMin > 0 ? ((selectedMin * 60 - remaining) / (selectedMin * 60)) * 100 : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Mode Tunnel : ${task.title}`}
      className="fixed inset-0 z-50 bg-[var(--sk-bg)] text-[var(--sk-ink)] flex flex-col overflow-y-auto"
    >
      {/* Top minimal bar */}
      <header className="px-6 h-14 flex items-center justify-between border-b border-[var(--sk-border)] shrink-0">
        <div className="flex items-center gap-2 text-xs font-medium text-[var(--sk-muted)]">
          <span className="w-2 h-2 rounded-full bg-[#B94A3E]" />
          <span>Mode Tunnel · Une seule tâche à la fois</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onUpdateSound({ playing: !soundState.playing })}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
              soundState.playing
                ? 'border-[#176B5E] bg-[#176B5E]/12 text-[#176B5E]'
                : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            {soundState.playing ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            <span>{soundState.playing ? 'Ambiance active' : 'Ambiance'}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            Quitter (Échap)
          </button>
        </div>
      </header>

      {/* Center focus stage */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-10 max-w-2xl mx-auto w-full space-y-8">
        <div className="text-center space-y-2.5">
          {task.project && (
            <p className="text-xs font-semibold uppercase tracking-widest text-[#B94A3E]">
              {task.project}
            </p>
          )}
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-snug">
            {task.title}
          </h1>
          {task.firstStep && (
            <p className="text-sm text-[var(--sk-muted)] max-w-lg mx-auto">
              Premier petit pas : <span className="text-[var(--sk-ink)]">{task.firstStep}</span>
            </p>
          )}
        </div>

        {/* Big Calm Timer */}
        <div className="w-full max-w-md rounded-2xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-6 text-center space-y-5 shadow-sm">
          <div className="flex justify-center gap-1.5">
            {[15, 25, 45].map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  setRunning(false);
                  setSelectedMin(m);
                  setRemaining(m * 60);
                }}
                className={`px-3 py-1 text-xs font-mono-tabular rounded-md border cursor-pointer ${
                  selectedMin === m
                    ? 'border-[#B94A3E] bg-[#B94A3E]/10 text-[#B94A3E] font-semibold'
                    : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                }`}
              >
                {m} min
              </button>
            ))}
          </div>

          <p className="text-6xl font-bold font-mono-tabular tracking-tight">
            {formatClock(remaining)}
          </p>

          <div className="h-1.5 rounded-full bg-[var(--sk-surface-muted)] overflow-hidden">
            <div
              className="h-full bg-[#B94A3E] transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                if (remaining === 0) setRemaining(selectedMin * 60);
                setRunning((r) => !r);
              }}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-medium rounded-xl bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
            >
              {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              <span>{running ? 'Pause' : 'Se concentrer'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setRemaining(selectedMin * 60);
              }}
              className="p-2.5 rounded-xl border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
              aria-label="Réinitialiser"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Subtasks if any */}
        {task.subtasks.length > 0 && (
          <div className="w-full max-w-md rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-2">
            <p className="text-xs font-semibold text-[var(--sk-muted)]">Étapes de cette tâche</p>
            <ul className="space-y-1.5">
              {task.subtasks.map((st) => (
                <li key={st.id}>
                  <button
                    type="button"
                    onClick={() => onToggleSubtask(task.id, st.id)}
                    className="flex items-center gap-2.5 text-sm text-left w-full py-1 cursor-pointer"
                  >
                    {st.done ? (
                      <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                    )}
                    <span className={st.done ? 'line-through text-[var(--sk-muted)]' : ''}>
                      {st.title}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Complete Task CTA */}
        <button
          type="button"
          onClick={() => {
            onCompleteTask(task.id);
            onClose();
          }}
          className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-xl border border-emerald-600/40 bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-600/20 cursor-pointer"
        >
          <CheckCircle2 className="w-4 h-4" />
          <span>Tâche terminée · Quitter le tunnel</span>
        </button>

        {/* Distraction Catcher -> Mental Inbox */}
        <form
          onSubmit={handleCapture}
          className="w-full max-w-md pt-4 border-t border-[var(--sk-border)] space-y-2"
        >
          <label className="flex items-center justify-between text-xs text-[var(--sk-muted)]">
            <span className="inline-flex items-center gap-1.5">
              <Inbox className="w-3.5 h-3.5" />
              Une pensée parasite ? Notez-la sans sortir du focus :
            </span>
            {capturedToast && (
              <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                Mis de côté !
              </span>
            )}
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={distraction}
              onChange={(e) => setDistraction(e.target.value)}
              placeholder="Ex. Penser à rappeler le garage, acheter des piles…"
              className="flex-1 px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] focus:outline-none focus:border-[#B94A3E]"
            />
            <button
              type="submit"
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              Capturer
            </button>
          </div>
        </form>
      </main>
    </div>
  );
}
