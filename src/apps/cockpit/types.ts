export type CockpitSectionId = 'today' | 'agenda' | 'kanban' | 'matrix' | 'review';

export type TaskStatus = 'todo' | 'doing' | 'waiting' | 'done';
export type TaskEnergy = 'low' | 'medium' | 'high';
export type EisenhowerQuadrant = 'q1' | 'q2' | 'q3' | 'q4';

export interface TaskSubtask {
  id: string;
  title: string;
  done: boolean;
}

export interface CockpitTask {
  id: string;
  title: string;
  notes: string;
  firstStep: string;
  project: string;
  status: TaskStatus;
  quadrant: EisenhowerQuadrant;
  energy: TaskEnergy;
  /** Estimated duration in minutes (e.g. 5, 15, 30, 60, 120) */
  durationMin: number;
  /** YYYY-MM-DD optional due date (appears in Agenda automatically without duplication) */
  dueDate: string;
  /** Pinned to Today list */
  scheduledToday: boolean;
  /** Single Most Important Task of the day */
  isDailyPriority: boolean;
  subtasks: TaskSubtask[];
  createdAt: number;
  completedAt?: number;
}

export interface CockpitInboxItem {
  id: string;
  text: string;
  createdAt: number;
  source?: 'manual' | 'tunnel';
}

export interface CockpitHabit {
  id: string;
  title: string;
  /** Days of week 0=Sun..6=Sat; empty means every day */
  daysOfWeek: number[];
  /** Completed date stamps YYYY-MM-DD */
  completedDates: string[];
  createdAt: number;
}

export interface CockpitEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM or '' for all-day
  endTime: string; // HH:MM or ''
  location: string;
  notes: string;
  color: string;
}

export interface TimedSequenceStep {
  id: string;
  label: string;
  minutes: number;
}

export interface CockpitSequence {
  id: string;
  name: string;
  steps: TimedSequenceStep[];
}

export interface FocusSessionLog {
  id: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  mode: 'pomodoro' | 'countdown' | 'sequence';
  taskTitle?: string;
  completedAt: number;
}

export interface DailyReflection {
  date: string; // YYYY-MM-DD
  winNote: string;
  completedTasksCount: number;
  focusMinutes: number;
  updatedAt: number;
}

export interface SoundMixerState {
  playing: boolean;
  masterVolume: number; // 0..1
  rain: number; // 0..1
  brown: number; // 0..1
  white: number; // 0..1
  pink: number; // 0..1
  syncWithPomodoro: boolean;
}

export interface CockpitPrefs {
  pomodoroWorkMin: number;
  pomodoroBreakMin: number;
  chimeEnabled: boolean;
  soundMixer: Omit<SoundMixerState, 'playing'>;
}

export const TASK_STATUS_META: Record<
  TaskStatus,
  { label: string; short: string; accentClass: string }
> = {
  todo: { label: 'À faire', short: 'À faire', accentClass: 'text-[var(--sk-ink)]' },
  doing: { label: 'En cours', short: 'En cours', accentClass: 'text-[#B94A3E]' },
  waiting: { label: 'En attente', short: 'Attente', accentClass: 'text-amber-700 dark:text-amber-400' },
  done: { label: 'Terminé', short: 'Fait', accentClass: 'text-emerald-700 dark:text-emerald-400' },
};

export const TASK_ENERGY_META: Record<
  TaskEnergy,
  { label: string; short: string; badgeClass: string }
> = {
  low: {
    label: 'Faible énergie',
    short: 'Douce',
    badgeClass: 'bg-sky-500/10 text-sky-700 dark:text-sky-300 border-sky-500/25',
  },
  medium: {
    label: 'Énergie normale',
    short: 'Normale',
    badgeClass: 'bg-[var(--sk-surface-muted)] text-[var(--sk-muted)] border-[var(--sk-border)]',
  },
  high: {
    label: 'Focus profond',
    short: 'Focus',
    badgeClass: 'bg-[#B94A3E]/10 text-[#B94A3E] border-[#B94A3E]/25',
  },
};

export const QUADRANT_META: Record<
  EisenhowerQuadrant,
  { label: string; subtitle: string; badgeClass: string }
> = {
  q1: {
    label: 'Urgent & Important',
    subtitle: 'À faire en priorité maintenant',
    badgeClass: 'border-red-500/35 bg-red-500/[0.04]',
  },
  q2: {
    label: 'Important, non urgent',
    subtitle: 'À planifier calmement',
    badgeClass: 'border-emerald-600/35 bg-emerald-600/[0.04]',
  },
  q3: {
    label: 'Urgent, peu important',
    subtitle: 'À expédier vite ou déléguer',
    badgeClass: 'border-amber-500/35 bg-amber-500/[0.04]',
  },
  q4: {
    label: 'Ni urgent ni important',
    subtitle: 'À reporter ou alléger',
    badgeClass: 'border-[var(--sk-border)] bg-[var(--sk-surface)]',
  },
};

export const DURATION_PRESETS = [5, 15, 30, 45, 60, 90, 120] as const;

export const PROJECT_PRESETS = [
  'Personnel',
  'Travail',
  'Maison',
  'Création',
  'Administratif',
] as const;
