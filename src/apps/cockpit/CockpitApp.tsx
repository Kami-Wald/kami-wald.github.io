import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BatteryLow,
  Calendar,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Crosshair,
  Flame,
  Inbox,
  Moon,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem } from '../../core/bus';
import { getAppById } from '../../core/registry';
import {
  AgendaView,
  KanbanView,
  MatrixView,
  ReviewView,
} from './AgendaAndBoardsView';
import { cockpitAudio } from './audioEngine';
import { FocusAndSoundPanel } from './FocusAndSoundPanel';
import {
  addDaysToStamp,
  DEFAULT_COCKPIT_PREFS,
  deleteCockpitEvent,
  deleteCockpitHabit,
  deleteCockpitInboxItem,
  deleteCockpitSequence,
  deleteCockpitTask,
  formatEstimatedFinishTime,
  formatMinutesFr,
  getLocalDateStamp,
  isHabitScheduledForDate,
  loadCockpitWorkspace,
  makeCockpitId,
  parseIcsEvents,
  saveCockpitEvent,
  saveCockpitHabit,
  saveCockpitInboxItem,
  saveCockpitPrefs,
  saveCockpitSequence,
  saveCockpitTask,
  saveDailyReflection,
  saveFocusLog,
} from './storage';
import { ShutdownModal, TaskModal } from './TaskAndShutdownModals';
import { TunnelModeOverlay } from './TunnelModeOverlay';
import {
  TASK_ENERGY_META,
  type CockpitEvent,
  type CockpitHabit,
  type CockpitInboxItem,
  type CockpitPrefs,
  type CockpitSectionId,
  type CockpitSequence,
  type CockpitTask,
  type DailyReflection,
  type EisenhowerQuadrant,
  type FocusSessionLog,
  type SoundMixerState,
  type TaskEnergy,
  type TaskStatus,
} from './types';

const DAY_LABELS = [
  { d: 1, label: 'L' },
  { d: 2, label: 'M' },
  { d: 3, label: 'M' },
  { d: 4, label: 'J' },
  { d: 5, label: 'V' },
  { d: 6, label: 'S' },
  { d: 0, label: 'D' },
];

export default function CockpitApp() {
  const app = getAppById('cockpit');
  const {
    activeSectionId,
    setActiveSectionId,
    openApp,
    recordRecent,
    notify,
    getInboxForApp,
    pendingLaunchMeta,
    clearPendingLaunchMeta,
  } = useSuite();

  const [loading, setLoading] = useState(true);
  const [tasks, setTasks] = useState<CockpitTask[]>([]);
  const [inbox, setInbox] = useState<CockpitInboxItem[]>([]);
  const [habits, setHabits] = useState<CockpitHabit[]>([]);
  const [events, setEvents] = useState<CockpitEvent[]>([]);
  const [sequences, setSequences] = useState<CockpitSequence[]>([]);
  const [focusLogs, setFocusLogs] = useState<FocusSessionLog[]>([]);
  const [reflections, setReflections] = useState<DailyReflection[]>([]);
  const [prefs, setPrefs] = useState<CockpitPrefs>(DEFAULT_COCKPIT_PREFS);

  // Live audio mixer state (never auto-plays on load!)
  const [soundState, setSoundState] = useState<SoundMixerState>({
    ...DEFAULT_COCKPIT_PREFS.soundMixer,
    playing: false,
  });

  // UI states
  const [quickInboxText, setQuickInboxText] = useState('');
  const [showInboxTriage, setShowInboxTriage] = useState(false);
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [energyFilter, setEnergyFilter] = useState<'all' | TaskEnergy>('all');
  const [maxMinutesFilter, setMaxMinutesFilter] = useState<number | null>(null);

  // Habits inline creation
  const [addingHabit, setAddingHabit] = useState(false);
  const [newHabitTitle, setNewHabitTitle] = useState('');
  const [newHabitDays, setNewHabitDays] = useState<number[]>([]);

  // Modals & Overlays
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<CockpitTask | null>(null);
  const [shutdownOpen, setShutdownOpen] = useState(false);
  const [tunnelTaskId, setTunnelTaskId] = useState<string | null>(null);
  const [autoStartPomodoroSignal, setAutoStartPomodoroSignal] = useState(0);

  const prefsSaveTimerRef = useRef<number | null>(null);
  const latestPrefsRef = useRef<CockpitPrefs>(prefs);

  const today = getLocalDateStamp();
  const tomorrow = addDaysToStamp(today, 1);

  const section: CockpitSectionId = (
    activeSectionId &&
    ['today', 'agenda', 'kanban', 'matrix', 'review'].includes(activeSectionId)
      ? activeSectionId
      : 'today'
  ) as CockpitSectionId;

  // Load workspace from IndexedDB
  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadCockpitWorkspace();
        if (!alive) return;
        setTasks(data.tasks);
        setInbox(data.inbox);
        setHabits(data.habits);
        setEvents(data.events);
        setSequences(data.sequences);
        setFocusLogs(data.focusLogs);
        setReflections(data.reflections);
        setPrefs(data.prefs);
        latestPrefsRef.current = data.prefs;
        setSoundState({ ...data.prefs.soundMixer, playing: false });
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
      cockpitAudio.stopMixer();
      if (prefsSaveTimerRef.current !== null) {
        window.clearTimeout(prefsSaveTimerRef.current);
        void saveCockpitPrefs(latestPrefsRef.current);
      }
    };
  }, []);

  // Sync live audio graph whenever soundState changes
  useEffect(() => {
    cockpitAudio.sync(soundState);
  }, [soundState]);

  // Handle Ctrl+K quick actions
  useEffect(() => {
    const qa = pendingLaunchMeta?.quickAction;
    if (!qa) return;
    if (qa === 'cockpit:new-task') {
      setEditingTask(null);
      setTaskModalOpen(true);
    } else if (qa === 'cockpit:focus') {
      setActiveSectionId('today');
      setAutoStartPomodoroSignal((n) => n + 1);
    }
    clearPendingLaunchMeta();
  }, [pendingLaunchMeta, clearPendingLaunchMeta, setActiveSectionId]);

  // Consume dropped .ics files from Skouar Exchange Bus
  const busItems = getInboxForApp('cockpit');
  useEffect(() => {
    if (busItems.length === 0) return;
    void (async () => {
      for (const item of busItems) {
        const consumed = consumeInboxItem('cockpit', item.id);
        if (!consumed) continue;
        if (consumed.name.toLowerCase().endsWith('.ics') || consumed.mimeType.includes('calendar')) {
          const text = await consumed.blob.text();
          const parsed = parseIcsEvents(text);
          if (parsed.length > 0) {
            setEvents((prev) =>
              [...prev, ...parsed].sort(
                (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
              ),
            );
            await Promise.all(parsed.map((ev) => saveCockpitEvent(ev)));
            setActiveSectionId('agenda');
            notify(`${parsed.length} événement(s) importé(s) depuis « ${consumed.name} ».`, 'success');
          }
        }
      }
    })();
  }, [busItems, notify, setActiveSectionId]);

  const schedulePrefsSave = useCallback((next: CockpitPrefs) => {
    latestPrefsRef.current = next;
    if (prefsSaveTimerRef.current !== null) {
      window.clearTimeout(prefsSaveTimerRef.current);
    }
    prefsSaveTimerRef.current = window.setTimeout(() => {
      prefsSaveTimerRef.current = null;
      void saveCockpitPrefs(next);
    }, 350);
  }, []);

  const handleUpdateSound = useCallback(
    (patch: Partial<SoundMixerState>) => {
      setSoundState((prev) => {
        const next = { ...prev, ...patch };
        const { playing: _omit, ...persistedMixer } = next;
        setPrefs((p) => {
          const nextPrefs = { ...p, soundMixer: persistedMixer };
          schedulePrefsSave(nextPrefs);
          return nextPrefs;
        });
        return next;
      });
    },
    [schedulePrefsSave],
  );

  const handleUpdateTimerPrefs = useCallback(
    (patch: { pomodoroWorkMin?: number; pomodoroBreakMin?: number; chimeEnabled?: boolean }) => {
      setPrefs((prev) => {
        const next = { ...prev, ...patch };
        schedulePrefsSave(next);
        return next;
      });
    },
    [schedulePrefsSave],
  );

  // --- Task Actions ---
  const handleSaveTask = useCallback(
    async (saved: CockpitTask) => {
      setTasks((prev) => {
        // Enforce single Daily Priority
        const normalized = saved.isDailyPriority
          ? prev.map((t) =>
              t.id !== saved.id && t.isDailyPriority ? { ...t, isDailyPriority: false } : t,
            )
          : prev;
        const exists = normalized.some((t) => t.id === saved.id);
        return exists
          ? normalized.map((t) => (t.id === saved.id ? saved : t))
          : [saved, ...normalized];
      });
      await saveCockpitTask(saved);
      if (saved.isDailyPriority) {
        for (const t of tasks) {
          if (t.id !== saved.id && t.isDailyPriority) {
            await saveCockpitTask({ ...t, isDailyPriority: false });
          }
        }
      }
      setTaskModalOpen(false);
      setEditingTask(null);
      void recordRecent({
        id: saved.id,
        appId: 'cockpit',
        title: saved.title,
        subtitle: saved.project || 'Cockpit',
      });
    },
    [tasks, recordRecent],
  );

  const handleDeleteTask = useCallback(async (id: string) => {
    setTasks((prev) => prev.filter((t) => t.id !== id));
    await deleteCockpitTask(id);
    setTaskModalOpen(false);
    setEditingTask(null);
  }, []);

  const handleToggleTaskDone = useCallback((taskId: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const becomingDone = t.status !== 'done';
        const next: CockpitTask = {
          ...t,
          status: becomingDone ? 'done' : 'todo',
          completedAt: becomingDone ? Date.now() : undefined,
        };
        void saveCockpitTask(next);
        return next;
      }),
    );
  }, []);

  const handleMoveTaskStatus = useCallback((taskId: string, nextStatus: TaskStatus) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const next: CockpitTask = {
          ...t,
          status: nextStatus,
          completedAt: nextStatus === 'done' ? Date.now() : undefined,
        };
        void saveCockpitTask(next);
        return next;
      }),
    );
  }, []);

  const handleChangeQuadrant = useCallback((taskId: string, quadrant: EisenhowerQuadrant) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const next = { ...t, quadrant };
        void saveCockpitTask(next);
        return next;
      }),
    );
  }, []);

  const handleToggleSubtask = useCallback((taskId: string, subtaskId: string) => {
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const next = {
          ...t,
          subtasks: t.subtasks.map((s) => (s.id === subtaskId ? { ...s, done: !s.done } : s)),
        };
        void saveCockpitTask(next);
        return next;
      }),
    );
  }, []);

  const handlePostponeToTomorrow = useCallback(
    (taskId: string) => {
      setTasks((prev) =>
        prev.map((t) => {
          if (t.id !== taskId) return t;
          const next: CockpitTask = {
            ...t,
            scheduledToday: false,
            isDailyPriority: false,
            dueDate: tomorrow,
          };
          void saveCockpitTask(next);
          return next;
        }),
      );
      notify('Tâche reportée à demain.');
    },
    [tomorrow, notify],
  );

  const handleQuickAddTodayTask = (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTaskTitle.trim();
    if (!title) return;
    const task: CockpitTask = {
      id: makeCockpitId('task'),
      title,
      notes: '',
      firstStep: '',
      project: 'Personnel',
      status: 'todo',
      quadrant: 'q2',
      energy: energyFilter !== 'all' ? energyFilter : 'medium',
      durationMin: maxMinutesFilter ?? 15,
      dueDate: today,
      scheduledToday: true,
      isDailyPriority: false,
      subtasks: [],
      createdAt: Date.now(),
    };
    setTasks((prev) => [task, ...prev]);
    void saveCockpitTask(task);
    setQuickTaskTitle('');
  };

  // --- Mental Inbox Actions ---
  const handleCaptureInbox = useCallback(
    (text: string, source: 'manual' | 'tunnel' = 'manual') => {
      const clean = text.trim();
      if (!clean) return;
      const item: CockpitInboxItem = {
        id: makeCockpitId('inb'),
        text: clean,
        createdAt: Date.now(),
        source,
      };
      setInbox((prev) => [item, ...prev]);
      void saveCockpitInboxItem(item);
    },
    [],
  );

  const handlePromoteInboxItem = (item: CockpitInboxItem, toToday: boolean) => {
    const task: CockpitTask = {
      id: makeCockpitId('task'),
      title: item.text,
      notes: '',
      firstStep: '',
      project: 'Personnel',
      status: 'todo',
      quadrant: toToday ? 'q1' : 'q2',
      energy: 'medium',
      durationMin: 15,
      dueDate: toToday ? today : '',
      scheduledToday: toToday,
      isDailyPriority: false,
      subtasks: [],
      createdAt: Date.now(),
    };
    setTasks((prev) => [task, ...prev]);
    void saveCockpitTask(task);
    setInbox((prev) => prev.filter((i) => i.id !== item.id));
    void deleteCockpitInboxItem(item.id);
    notify(toToday ? 'Déplacé dans Aujourd’hui.' : 'Déplacé dans le Kanban.');
  };

  const handleDeleteInboxItem = (id: string) => {
    setInbox((prev) => prev.filter((i) => i.id !== id));
    void deleteCockpitInboxItem(id);
  };

  const handleMoveTaskToInbox = useCallback(
    (taskId: string) => {
      const target = tasks.find((t) => t.id === taskId);
      if (!target) return;
      handleCaptureInbox(target.title, 'manual');
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      void deleteCockpitTask(taskId);
      notify('Renvoyé dans la boîte de tri.');
    },
    [tasks, handleCaptureInbox, notify],
  );

  // --- Habit Actions ---
  const handleToggleHabitToday = (habit: CockpitHabit) => {
    const done = habit.completedDates.includes(today);
    const next: CockpitHabit = {
      ...habit,
      completedDates: done
        ? habit.completedDates.filter((d) => d !== today)
        : [...habit.completedDates, today],
    };
    setHabits((prev) => prev.map((h) => (h.id === next.id ? next : h)));
    void saveCockpitHabit(next);
  };

  const handleAddHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHabitTitle.trim()) return;
    const h: CockpitHabit = {
      id: makeCockpitId('hab'),
      title: newHabitTitle.trim(),
      daysOfWeek: newHabitDays,
      completedDates: [],
      createdAt: Date.now(),
    };
    setHabits((prev) => [...prev, h]);
    void saveCockpitHabit(h);
    setNewHabitTitle('');
    setNewHabitDays([]);
    setAddingHabit(false);
  };

  const handleDeleteHabit = (id: string) => {
    setHabits((prev) => prev.filter((h) => h.id !== id));
    void deleteCockpitHabit(id);
  };

  // --- Focus Log & Reflections ---
  const handleLogFocusSession = useCallback(
    (minutes: number, mode: 'pomodoro' | 'countdown' | 'sequence', taskTitle?: string) => {
      const log: FocusSessionLog = {
        id: makeCockpitId('foc'),
        date: getLocalDateStamp(),
        minutes,
        mode,
        taskTitle,
        completedAt: Date.now(),
      };
      setFocusLogs((prev) => [log, ...prev]);
      void saveFocusLog(log);
    },
    [],
  );

  const handleSaveSequence = useCallback((seq: CockpitSequence) => {
    setSequences((prev) => [...prev, seq]);
    void saveCockpitSequence(seq);
  }, []);

  const handleDeleteSequence = useCallback((id: string) => {
    setSequences((prev) => prev.filter((s) => s.id !== id));
    void deleteCockpitSequence(id);
  }, []);

  // --- Derived Today Data ---
  const todayTasksAll = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.scheduledToday ||
          t.isDailyPriority ||
          (t.dueDate && t.dueDate <= today && t.status !== 'done'),
      ),
    [tasks, today],
  );

  const dailyPriorityTask = useMemo(
    () => todayTasksAll.find((t) => t.isDailyPriority && t.status !== 'done') ?? null,
    [todayTasksAll],
  );

  const remainingToday = useMemo(
    () => todayTasksAll.filter((t) => t.status !== 'done'),
    [todayTasksAll],
  );

  const completedToday = useMemo(
    () =>
      tasks.filter(
        (t) =>
          t.status === 'done' &&
          t.completedAt &&
          getLocalDateStamp(new Date(t.completedAt)) === today,
      ),
    [tasks, today],
  );

  const filteredTodayList = useMemo(
    () =>
      todayTasksAll.filter((t) => {
        if (dailyPriorityTask && t.id === dailyPriorityTask.id) return false;
        if (energyFilter !== 'all' && t.energy !== energyFilter) return false;
        if (maxMinutesFilter !== null && t.durationMin > maxMinutesFilter) return false;
        return true;
      }),
    [todayTasksAll, dailyPriorityTask, energyFilter, maxMinutesFilter],
  );

  const todayBudgetMinutes = useMemo(
    () => remainingToday.reduce((sum, t) => sum + (t.durationMin || 0), 0),
    [remainingToday],
  );

  const focusMinutesToday = useMemo(
    () => focusLogs.filter((l) => l.date === today).reduce((s, l) => s + l.minutes, 0),
    [focusLogs, today],
  );

  const todayHabits = useMemo(
    () => habits.filter((h) => isHabitScheduledForDate(h, today)),
    [habits, today],
  );

  const todayEvents = useMemo(
    () => events.filter((ev) => ev.date === today),
    [events, today],
  );

  const tunnelTask = useMemo(
    () => (tunnelTaskId ? tasks.find((t) => t.id === tunnelTaskId) ?? null : null),
    [tasks, tunnelTaskId],
  );

  const todayReflection = reflections.find((r) => r.date === today);

  const handlePostponeAllRemaining = () => {
    const ids = remainingToday.map((t) => t.id);
    setTasks((prev) =>
      prev.map((t) => {
        if (!ids.includes(t.id)) return t;
        const next: CockpitTask = {
          ...t,
          scheduledToday: false,
          isDailyPriority: false,
          dueDate: tomorrow,
        };
        void saveCockpitTask(next);
        return next;
      }),
    );
    notify(`${ids.length} tâche(s) reportée(s) à demain.`);
  };

  const handleSaveReflection = (winNote: string) => {
    const entry: DailyReflection = {
      date: today,
      winNote,
      completedTasksCount: completedToday.length,
      focusMinutes: focusMinutesToday,
      updatedAt: Date.now(),
    };
    setReflections((prev) => [entry, ...prev.filter((r) => r.date !== today)]);
    void saveDailyReflection(entry);
    notify('Journée clôturée. Belle soirée !', 'success');
  };

  return (
    <AppShell
      app={app}
      contextTitle={
        section === 'today'
          ? new Date().toLocaleDateString('fr-FR', {
              weekday: 'long',
              day: 'numeric',
              month: 'long',
            })
          : undefined
      }
      onNewAction={() => {
        setEditingTask(null);
        setTaskModalOpen(true);
      }}
      newLabel="Nouvelle tâche"
      headerActions={
        <button
          type="button"
          onClick={() => setShutdownOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:border-[#B94A3E] cursor-pointer"
        >
          <Moon className="w-3.5 h-3.5 text-[#B94A3E]" />
          <span className="hidden sm:inline">Boucler la journée</span>
        </button>
      }
      statusLine={
        <span>
          Charge du jour : <strong className="font-mono-tabular">{formatMinutesFr(todayBudgetMinutes)}</strong>
          {todayBudgetMinutes > 0
            ? ` · fin estimée vers ${formatEstimatedFinishTime(todayBudgetMinutes)}`
            : ' · journée légère'}
        </span>
      }
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {loading ? (
          <div className="py-16 text-center text-sm text-[var(--sk-muted)]">
            Préparation de Cockpit…
          </div>
        ) : section === 'today' ? (
          /* =============================================================== */
          /* SECTION 1: AUJOURD'HUI (2-COLUMN SERENE WORKSPACE)              */
          /* =============================================================== */
          <div className="space-y-5">
            {/* Mental Inbox Quick Dump Bar */}
            <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-3.5 space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickInboxText.trim()) return;
                  handleCaptureInbox(quickInboxText, 'manual');
                  setQuickInboxText('');
                  notify('Noté dans la boîte de tri.');
                }}
                className="flex flex-wrap sm:flex-nowrap items-center gap-2"
              >
                <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                  <Inbox className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                  <input
                    type="text"
                    value={quickInboxText}
                    onChange={(e) => setQuickInboxText(e.target.value)}
                    placeholder="Vider sa tête en 2 secondes (idée, tâche, rappel)…"
                    className="flex-1 bg-transparent text-sm text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[#B94A3E] cursor-pointer"
                  >
                    Capturer
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowInboxTriage((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer ${
                      inbox.length > 0
                        ? 'border-[#B94A3E]/40 bg-[#B94A3E]/8 text-[#B94A3E]'
                        : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                    }`}
                  >
                    <span>Boîte de tri</span>
                    <span className="font-mono-tabular font-semibold">({inbox.length})</span>
                  </button>
                </div>
              </form>

              {showInboxTriage && (
                <div className="pt-2.5 border-t border-[var(--sk-border)] space-y-2">
                  {inbox.length === 0 ? (
                    <p className="text-xs text-[var(--sk-muted)]">
                      Boîte de tri vide — rien ne traîne dans votre tête.
                    </p>
                  ) : (
                    inbox.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          {item.source === 'tunnel' && (
                            <span className="px-1.5 py-0.5 rounded bg-[#B94A3E]/12 text-[#B94A3E] text-[10px] font-medium shrink-0">
                              Tunnel
                            </span>
                          )}
                          <span className="text-[var(--sk-ink)] truncate">{item.text}</span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePromoteInboxItem(item, true)}
                            className="px-2 py-1 rounded border border-[var(--sk-border)] hover:border-[#B94A3E] cursor-pointer"
                          >
                            Aujourd’hui
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePromoteInboxItem(item, false)}
                            className="px-2 py-1 rounded border border-[var(--sk-border)] hover:border-[var(--sk-ink)] cursor-pointer"
                          >
                            Kanban
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteInboxItem(item.id)}
                            className="p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                            aria-label="Supprimer cette note"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </section>

            {/* 2-Column Layout */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN (7/12): MIT + Filters + Today Tasks + Habits */}
              <div className="lg:col-span-7 space-y-5">
                {/* Daily Time Budget Strip */}
                <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] text-xs">
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#B94A3E]" />
                    <span className="text-[var(--sk-muted)]">Budget temps du jour :</span>
                    <strong className="font-mono-tabular text-[var(--sk-ink)]">
                      {formatMinutesFr(todayBudgetMinutes)}
                    </strong>
                    {todayBudgetMinutes > 0 && (
                      <span className="text-[var(--sk-muted)]">
                        · fin estimée à{' '}
                        <strong className="font-mono-tabular text-[var(--sk-ink)]">
                          {formatEstimatedFinishTime(todayBudgetMinutes)}
                        </strong>
                      </span>
                    )}
                  </div>
                  <span className="text-[var(--sk-muted)] font-mono-tabular">
                    {completedToday.length} terminée(s) · {formatMinutesFr(focusMinutesToday)} focus
                  </span>
                </div>

                {/* Single Daily Priority (MIT) */}
                {dailyPriorityTask ? (
                  <section className="rounded-xl border-2 border-[#B94A3E]/45 bg-[#B94A3E]/[0.04] p-4 sm:p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#B94A3E]">
                        <Star className="w-3.5 h-3.5 fill-current" />
                        Priorité unique du jour
                      </span>
                      <span className="text-xs font-mono-tabular text-[var(--sk-muted)]">
                        {formatMinutesFr(dailyPriorityTask.durationMin)} · {dailyPriorityTask.project}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingTask(dailyPriorityTask);
                            setTaskModalOpen(true);
                          }}
                          className="text-left cursor-pointer"
                        >
                          <h3 className="text-base font-bold text-[var(--sk-ink)] leading-snug">
                            {dailyPriorityTask.title}
                          </h3>
                        </button>
                        {dailyPriorityTask.firstStep && (
                          <p className="text-xs text-[var(--sk-muted)]">
                            Premier petit pas : {dailyPriorityTask.firstStep}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setTunnelTaskId(dailyPriorityTask.id)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                        Ouvrir en mode Tunnel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleTaskDone(dailyPriorityTask.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-emerald-600 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Terminer
                      </button>
                    </div>
                  </section>
                ) : (
                  <div className="rounded-xl border border-dashed border-[var(--sk-border)] bg-[var(--sk-surface)]/50 px-4 py-3 flex items-center justify-between gap-3 text-xs text-[var(--sk-muted)]">
                    <span className="inline-flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#B94A3E]" />
                      Aucune priorité unique définie aujourd’hui (cochez « Priorité unique » sur une tâche).
                    </span>
                  </div>
                )}

                {/* Today's Agenda Events mini-strip if any */}
                {todayEvents.length > 0 && (
                  <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--sk-ink)]">
                        <Calendar className="w-3.5 h-3.5 text-[#B94A3E]" />
                        Rendez-vous du jour
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveSectionId('agenda')}
                        className="text-xs text-[#B94A3E] hover:underline cursor-pointer"
                      >
                        Voir l’agenda
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {todayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className="px-2.5 py-1.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] text-xs flex items-center gap-1.5"
                        >
                          {ev.startTime && (
                            <span className="font-mono-tabular font-semibold text-[#B94A3E]">
                              {ev.startTime}
                            </span>
                          )}
                          <span className="text-[var(--sk-ink)]">{ev.title}</span>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Energy & "J'ai X minutes" Calm Filter + Today Tasks */}
                <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
                      Tâches d’aujourd’hui
                    </h2>
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setEnergyFilter((prev) => (prev === 'low' ? 'all' : 'low'))
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                          energyFilter === 'low'
                            ? 'border-sky-600 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                            : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                        }`}
                        title="Filtrer uniquement les tâches douces / faible énergie"
                      >
                        <BatteryLow className="w-3.5 h-3.5" />
                        Faible énergie
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEnergyFilter((prev) => (prev === 'high' ? 'all' : 'high'))
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border font-medium cursor-pointer ${
                          energyFilter === 'high'
                            ? 'border-[#B94A3E] bg-[#B94A3E]/12 text-[#B94A3E]'
                            : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                        }`}
                      >
                        <Flame className="w-3.5 h-3.5" />
                        Focus
                      </button>
                      {[15, 30].map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setMaxMinutesFilter((prev) => (prev === m ? null : m))
                          }
                          className={`px-2 py-1 rounded-md border font-mono-tabular cursor-pointer ${
                            maxMinutesFilter === m
                              ? 'border-[#B94A3E] bg-[#B94A3E] text-white'
                              : 'border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                          }`}
                        >
                          J’ai {m}m
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Quick-add today task */}
                  <form onSubmit={handleQuickAddTodayTask} className="flex gap-2">
                    <input
                      type="text"
                      value={quickTaskTitle}
                      onChange={(e) => setQuickTaskTitle(e.target.value)}
                      placeholder="Ajouter une tâche pour aujourd’hui…"
                      className="flex-1 px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#B94A3E]"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-2 text-xs font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
                    >
                      Ajouter
                    </button>
                  </form>

                  {filteredTodayList.length === 0 ? (
                    <p className="text-xs text-[var(--sk-muted)] py-3 text-center">
                      {energyFilter !== 'all' || maxMinutesFilter !== null
                        ? 'Aucune tâche ne correspond à ce filtre énergie / durée.'
                        : 'Aucune autre tâche prévue aujourd’hui.'}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[var(--sk-border)]">
                      {filteredTodayList.map((t) => {
                        const isDone = t.status === 'done';
                        return (
                          <li
                            key={t.id}
                            className="py-3 flex items-start justify-between gap-3 group"
                          >
                            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() => handleToggleTaskDone(t.id)}
                                className="mt-0.5 text-[var(--sk-muted)] hover:text-emerald-600 cursor-pointer shrink-0"
                                aria-label={isDone ? 'Rouvrir la tâche' : 'Terminer la tâche'}
                              >
                                {isDone ? (
                                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                                ) : (
                                  <Circle className="w-4 h-4" />
                                )}
                              </button>

                              <div className="min-w-0 flex-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingTask(t);
                                    setTaskModalOpen(true);
                                  }}
                                  className="text-left w-full cursor-pointer"
                                >
                                  <p
                                    className={`text-sm font-medium leading-snug ${
                                      isDone
                                        ? 'line-through text-[var(--sk-muted)]'
                                        : 'text-[var(--sk-ink)]'
                                    }`}
                                  >
                                    {t.title}
                                  </p>
                                </button>
                                {t.firstStep && !isDone && (
                                  <p className="text-[11px] text-[var(--sk-muted)] mt-0.5">
                                    1er pas : {t.firstStep}
                                  </p>
                                )}
                                <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-[var(--sk-muted)]">
                                  <span>{t.project}</span>
                                  <span>·</span>
                                  <span className="font-mono-tabular">
                                    {formatMinutesFr(t.durationMin)}
                                  </span>
                                  <span
                                    className={`px-1.5 py-0.2 rounded border text-[10px] ${TASK_ENERGY_META[t.energy].badgeClass}`}
                                  >
                                    {TASK_ENERGY_META[t.energy].short}
                                  </span>
                                  {t.subtasks.length > 0 && (
                                    <span className="font-mono-tabular">
                                      · {t.subtasks.filter((s) => s.done).length}/{t.subtasks.length} étapes
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {!isDone && (
                              <div className="flex items-center gap-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setTunnelTaskId(t.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded-md border border-[var(--sk-border)] text-[#B94A3E] hover:bg-[#B94A3E]/10 cursor-pointer"
                                  title="Se concentrer sur cette tâche en mode Tunnel"
                                >
                                  <Crosshair className="w-3 h-3" />
                                  <span className="hidden sm:inline">Tunnel</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handlePostponeToTomorrow(t.id)}
                                  className="p-1.5 rounded-md border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                                  title="Reporter à demain"
                                >
                                  <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {/* Daily Routines / Habits */}
                <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
                      Routines & Habitudes du jour
                    </h2>
                    <button
                      type="button"
                      onClick={() => setAddingHabit((v) => !v)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#B94A3E] hover:underline cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Ajouter
                    </button>
                  </div>

                  {addingHabit && (
                    <form
                      onSubmit={handleAddHabit}
                      className="p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-2.5"
                    >
                      <input
                        type="text"
                        required
                        value={newHabitTitle}
                        onChange={(e) => setNewHabitTitle(e.target.value)}
                        placeholder="Ex. Lire 10 pages, s’étirer, arroser les plantes…"
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-[var(--sk-muted)] mr-1">Jours :</span>
                          {DAY_LABELS.map((item) => {
                            const active = newHabitDays.includes(item.d);
                            return (
                              <button
                                key={item.d}
                                type="button"
                                onClick={() =>
                                  setNewHabitDays((prev) =>
                                    prev.includes(item.d)
                                      ? prev.filter((x) => x !== item.d)
                                      : [...prev, item.d],
                                  )
                                }
                                className={`w-6 h-6 rounded text-[11px] font-medium border cursor-pointer ${
                                  active
                                    ? 'border-[#176B5E] bg-[#176B5E] text-white'
                                    : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                                }`}
                              >
                                {item.label}
                              </button>
                            );
                          })}
                          <span className="text-[10px] text-[var(--sk-muted)] ml-1">
                            {newHabitDays.length === 0 ? '(tous les jours)' : ''}
                          </span>
                        </div>
                        <button
                          type="submit"
                          className="px-3 py-1 text-xs font-medium rounded-md bg-[#176B5E] text-white cursor-pointer"
                        >
                          Créer
                        </button>
                      </div>
                    </form>
                  )}

                  {todayHabits.length === 0 ? (
                    <p className="text-xs text-[var(--sk-muted)]">
                      Aucune routine prévue aujourd’hui.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {todayHabits.map((h) => {
                        const done = h.completedDates.includes(today);
                        return (
                          <li
                            key={h.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg hover:bg-[var(--sk-surface-muted)] transition-colors group"
                          >
                            <button
                              type="button"
                              onClick={() => handleToggleHabitToday(h)}
                              className="flex items-center gap-2.5 text-left flex-1 cursor-pointer"
                            >
                              <span
                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                  done
                                    ? 'bg-[#176B5E] border-[#176B5E] text-white'
                                    : 'border-[var(--sk-border-strong)]'
                                }`}
                              >
                                {done && <Check className="w-3 h-3" />}
                              </span>
                              <span
                                className={`text-sm ${
                                  done ? 'line-through text-[var(--sk-muted)]' : 'text-[var(--sk-ink)]'
                                }`}
                              >
                                {h.title}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteHabit(h.id)}
                              className="opacity-0 group-hover:opacity-100 text-[var(--sk-muted)] hover:text-red-600 p-1 cursor-pointer"
                              aria-label="Supprimer cette routine"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>
              </div>

              {/* RIGHT COLUMN (5/12): Focus, Timers, Breathing, Sequences & Ambient Sound Mixer */}
              <aside className="lg:col-span-5 lg:sticky lg:top-6">
                <FocusAndSoundPanel
                  tasks={tasks}
                  sequences={sequences}
                  workMin={prefs.pomodoroWorkMin}
                  breakMin={prefs.pomodoroBreakMin}
                  chimeEnabled={prefs.chimeEnabled}
                  soundState={soundState}
                  autoStartPomodoroSignal={autoStartPomodoroSignal}
                  onUpdateTimerPrefs={handleUpdateTimerPrefs}
                  onUpdateSound={handleUpdateSound}
                  onLogFocusSession={handleLogFocusSession}
                  onSaveSequence={handleSaveSequence}
                  onDeleteSequence={handleDeleteSequence}
                  onNotify={notify}
                />
              </aside>
            </div>
          </div>
        ) : section === 'agenda' ? (
          <AgendaView
            events={events}
            tasks={tasks}
            onSaveEvent={(ev) => {
              setEvents((prev) =>
                [...prev, ev].sort(
                  (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
                ),
              );
              void saveCockpitEvent(ev);
            }}
            onDeleteEvent={(id) => {
              setEvents((prev) => prev.filter((e) => e.id !== id));
              void deleteCockpitEvent(id);
            }}
            onImportEvents={(imported) => {
              setEvents((prev) =>
                [...prev, ...imported].sort(
                  (a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime),
                ),
              );
              void Promise.all(imported.map((ev) => saveCockpitEvent(ev)));
            }}
            onEditTask={(t) => {
              setEditingTask(t);
              setTaskModalOpen(true);
            }}
            onStartTunnel={(t) => setTunnelTaskId(t.id)}
            onNotify={notify}
          />
        ) : section === 'kanban' ? (
          <KanbanView
            tasks={tasks}
            onMoveStatus={handleMoveTaskStatus}
            onEditTask={(t) => {
              setEditingTask(t);
              setTaskModalOpen(true);
            }}
            onStartTunnel={(t) => setTunnelTaskId(t.id)}
            onNewTask={() => {
              setEditingTask(null);
              setTaskModalOpen(true);
            }}
          />
        ) : section === 'matrix' ? (
          <MatrixView
            tasks={tasks}
            onChangeQuadrant={handleChangeQuadrant}
            onToggleDone={handleToggleTaskDone}
            onEditTask={(t) => {
              setEditingTask(t);
              setTaskModalOpen(true);
            }}
            onStartTunnel={(t) => setTunnelTaskId(t.id)}
          />
        ) : (
          <ReviewView
            tasks={tasks}
            habits={habits}
            focusLogs={focusLogs}
            reflections={reflections}
            onOpenShutdown={() => setShutdownOpen(true)}
            onNotify={notify}
            onOpenPlume={() => openApp('plume', 'documents')}
          />
        )}
      </div>

      <TaskModal
        open={taskModalOpen}
        task={editingTask}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        onSave={(saved) => void handleSaveTask(saved)}
        onDelete={(id) => void handleDeleteTask(id)}
      />

      <ShutdownModal
        open={shutdownOpen}
        completedToday={completedToday}
        remainingToday={remainingToday}
        focusMinutesToday={focusMinutesToday}
        initialWinNote={todayReflection?.winNote ?? ''}
        onClose={() => setShutdownOpen(false)}
        onPostponeTaskToTomorrow={handlePostponeToTomorrow}
        onMoveTaskToInbox={handleMoveTaskToInbox}
        onPostponeAllRemaining={handlePostponeAllRemaining}
        onSaveReflection={handleSaveReflection}
      />

      {tunnelTask && (
        <TunnelModeOverlay
          task={tunnelTask}
          workMin={prefs.pomodoroWorkMin}
          chimeEnabled={prefs.chimeEnabled}
          soundState={soundState}
          onUpdateSound={handleUpdateSound}
          onToggleSubtask={handleToggleSubtask}
          onCompleteTask={handleToggleTaskDone}
          onCaptureDistraction={(text) => handleCaptureInbox(text, 'tunnel')}
          onLogFocusSession={handleLogFocusSession}
          onClose={() => setTunnelTaskId(null)}
        />
      )}
    </AppShell>
  );
}
