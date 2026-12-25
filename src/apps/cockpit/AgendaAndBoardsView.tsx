import { useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Download,
  FileText,
  Moon,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { sendToAppInbox } from '../../core/bus';
import {
  addDaysToStamp,
  buildIcsContent,
  formatMinutesFr,
  getLocalDateStamp,
  makeCockpitId,
  parseIcsEvents,
} from './storage';
import {
  QUADRANT_META,
  TASK_ENERGY_META,
  TASK_STATUS_META,
  type CockpitEvent,
  type CockpitHabit,
  type CockpitTask,
  type DailyReflection,
  type EisenhowerQuadrant,
  type FocusSessionLog,
  type TaskEnergy,
  type TaskStatus,
} from './types';

function downloadTextFile(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/* ========================================================================= */
/* 1. AGENDA VIEW (Week + Month, Events + Dated Tasks, ICS Import / Export)  */
/* ========================================================================= */

interface AgendaViewProps {
  events: CockpitEvent[];
  tasks: CockpitTask[];
  onSaveEvent: (ev: CockpitEvent) => void;
  onDeleteEvent: (id: string) => void;
  onImportEvents: (events: CockpitEvent[]) => void;
  onEditTask: (task: CockpitTask) => void;
  onStartTunnel: (task: CockpitTask) => void;
  onNotify: (msg: string) => void;
}

export function AgendaView({
  events,
  tasks,
  onSaveEvent,
  onDeleteEvent,
  onImportEvents,
  onEditTask,
  onStartTunnel,
  onNotify,
}: AgendaViewProps) {
  const icsInputRef = useRef<HTMLInputElement>(null);
  const [viewMode, setViewMode] = useState<'week' | 'month'>('week');
  const [anchorDate, setAnchorDate] = useState(() => getLocalDateStamp());
  const [selectedDay, setSelectedDay] = useState(() => getLocalDateStamp());

  // Inline add event
  const [evTitle, setEvTitle] = useState('');
  const [evStart, setEvStart] = useState('09:00');
  const [evEnd, setEvEnd] = useState('10:00');
  const [evLoc, setEvLoc] = useState('');

  const today = getLocalDateStamp();

  // Compute Monday of the anchor week
  const weekDays = useMemo(() => {
    const d = new Date(`${anchorDate}T12:00:00`);
    const dayIdx = (d.getDay() + 6) % 7; // Mon=0..Sun=6
    const monday = addDaysToStamp(anchorDate, -dayIdx);
    return Array.from({ length: 7 }, (_, i) => addDaysToStamp(monday, i));
  }, [anchorDate]);

  // Compute Month calendar grid (starts Monday)
  const monthDays = useMemo(() => {
    const d = new Date(`${anchorDate}T12:00:00`);
    const year = d.getFullYear();
    const month = d.getMonth();
    const first = new Date(year, month, 1, 12);
    const firstDow = (first.getDay() + 6) % 7;
    const startStamp = addDaysToStamp(getLocalDateStamp(first), -firstDow);
    return Array.from({ length: 42 }, (_, i) => {
      const stamp = addDaysToStamp(startStamp, i);
      const dt = new Date(`${stamp}T12:00:00`);
      return { stamp, inMonth: dt.getMonth() === month };
    });
  }, [anchorDate]);

  const itemsByDate = useMemo(() => {
    const map = new Map<string, { events: CockpitEvent[]; tasks: CockpitTask[] }>();
    const ensure = (d: string) => {
      let bucket = map.get(d);
      if (!bucket) {
        bucket = { events: [], tasks: [] };
        map.set(d, bucket);
      }
      return bucket;
    };
    for (const ev of events) ensure(ev.date).events.push(ev);
    for (const t of tasks) {
      if (t.dueDate && t.status !== 'done') ensure(t.dueDate).tasks.push(t);
    }
    return map;
  }, [events, tasks]);

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!evTitle.trim()) return;
    onSaveEvent({
      id: makeCockpitId('evt'),
      title: evTitle.trim(),
      date: selectedDay,
      startTime: evStart,
      endTime: evEnd,
      location: evLoc.trim(),
      notes: '',
      color: '#B94A3E',
    });
    setEvTitle('');
    setEvLoc('');
    onNotify('Événement ajouté à l’agenda.');
  };

  const handleImportIcs = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    const parsed = parseIcsEvents(text);
    if (parsed.length === 0) {
      onNotify('Aucun événement valide trouvé dans ce fichier .ics.');
      return;
    }
    onImportEvents(parsed);
    onNotify(`${parsed.length} événement(s) importé(s) dans l’agenda.`);
  };

  const handleExportIcs = () => {
    const content = buildIcsContent(events, tasks);
    downloadTextFile(content, `cockpit-agenda-${today}.ics`, 'text/calendar;charset=utf-8');
    onNotify('Calendrier .ics exporté.');
  };

  const stepPeriod = (dir: -1 | 1) => {
    if (viewMode === 'week') {
      setAnchorDate((prev) => addDaysToStamp(prev, dir * 7));
    } else {
      const d = new Date(`${anchorDate}T12:00:00`);
      d.setMonth(d.getMonth() + dir);
      setAnchorDate(getLocalDateStamp(d));
    }
  };

  const headerLabel = new Date(`${anchorDate}T12:00:00`).toLocaleDateString('fr-FR', {
    month: 'long',
    year: 'numeric',
  });

  const selectedBucket = itemsByDate.get(selectedDay) ?? { events: [], tasks: [] };

  return (
    <div className="space-y-5">
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                viewMode === 'week' ? 'bg-[#B94A3E] text-white' : 'text-[var(--sk-muted)]'
              }`}
            >
              Semaine
            </button>
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                viewMode === 'month' ? 'bg-[#B94A3E] text-white' : 'text-[var(--sk-muted)]'
              }`}
            >
              Mois
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => stepPeriod(-1)}
              className="p-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              aria-label="Période précédente"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAnchorDate(today);
                setSelectedDay(today);
              }}
              className="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              Aujourd’hui
            </button>
            <button
              type="button"
              onClick={() => stepPeriod(1)}
              className="p-1.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              aria-label="Période suivante"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <h2 className="text-sm font-semibold capitalize text-[var(--sk-ink)] ml-1">
            {headerLabel}
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => icsInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Importer .ics
          </button>
          <input
            ref={icsInputRef}
            type="file"
            accept=".ics,text/calendar"
            className="hidden"
            onChange={(e) => {
              void handleImportIcs(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={handleExportIcs}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter .ics
          </button>
        </div>
      </div>

      {/* Calendar Grid */}
      {viewMode === 'week' ? (
        <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
          {weekDays.map((stamp) => {
            const dt = new Date(`${stamp}T12:00:00`);
            const bucket = itemsByDate.get(stamp) ?? { events: [], tasks: [] };
            const isToday = stamp === today;
            const isSelected = stamp === selectedDay;
            return (
              <div
                key={stamp}
                onClick={() => setSelectedDay(stamp)}
                className={`rounded-xl border p-3 min-h-[175px] flex flex-col gap-2 cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-[#B94A3E] bg-[var(--sk-surface)]'
                    : 'border-[var(--sk-border)] bg-[var(--sk-surface)]/70 hover:border-[var(--sk-muted)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[11px] uppercase text-[var(--sk-muted)] font-medium">
                    {dt.toLocaleDateString('fr-FR', { weekday: 'short' })}
                  </span>
                  <span
                    className={`w-6 h-6 rounded-md text-xs font-mono-tabular font-semibold flex items-center justify-center ${
                      isToday ? 'bg-[#B94A3E] text-white' : 'text-[var(--sk-ink)]'
                    }`}
                  >
                    {dt.getDate()}
                  </span>
                </div>
                <div className="space-y-1 flex-1">
                  {bucket.events.map((ev) => (
                    <div
                      key={ev.id}
                      className="px-2 py-1 rounded text-[11px] bg-[#B94A3E]/12 text-[var(--sk-ink)] border-l-2 border-[#B94A3E] truncate"
                      title={ev.title}
                    >
                      {ev.startTime ? <span className="font-mono-tabular opacity-75 mr-1">{ev.startTime}</span> : null}
                      {ev.title}
                    </div>
                  ))}
                  {bucket.tasks.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEditTask(t);
                      }}
                      className="w-full text-left px-2 py-1 rounded text-[11px] bg-[var(--sk-bg)] border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] truncate cursor-pointer"
                      title={`Échéance tâche : ${t.title}`}
                    >
                      [Tâche] {t.title}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden">
          <div className="grid grid-cols-7 border-b border-[var(--sk-border)] bg-[var(--sk-bg)] text-center text-[11px] font-semibold text-[var(--sk-muted)] py-2">
            {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-[var(--sk-border)]">
            {monthDays.map(({ stamp, inMonth }) => {
              const dt = new Date(`${stamp}T12:00:00`);
              const bucket = itemsByDate.get(stamp) ?? { events: [], tasks: [] };
              const isToday = stamp === today;
              const isSelected = stamp === selectedDay;
              return (
                <button
                  key={stamp}
                  type="button"
                  onClick={() => setSelectedDay(stamp)}
                  className={`min-h-[82px] p-1.5 text-left flex flex-col gap-1 transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#B94A3E]/[0.06]' : ''
                  } ${!inMonth ? 'opacity-45' : ''}`}
                >
                  <span
                    className={`w-5 h-5 rounded text-[11px] font-mono-tabular font-semibold flex items-center justify-center ${
                      isToday ? 'bg-[#B94A3E] text-white' : 'text-[var(--sk-ink)]'
                    }`}
                  >
                    {dt.getDate()}
                  </span>
                  {bucket.events.slice(0, 2).map((ev) => (
                    <span
                      key={ev.id}
                      className="block px-1 py-0.5 rounded bg-[#B94A3E]/12 text-[10px] truncate w-full"
                    >
                      {ev.title}
                    </span>
                  ))}
                  {bucket.tasks.length > 0 && (
                    <span className="text-[10px] text-[var(--sk-muted)]">
                      +{bucket.tasks.length} tâche(s)
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Day Detail + Inline Event Creator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#B94A3E]" />
            <h3 className="text-sm font-semibold capitalize">
              {new Date(`${selectedDay}T12:00:00`).toLocaleDateString('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
              })}
            </h3>
          </div>

          {selectedBucket.events.length === 0 && selectedBucket.tasks.length === 0 ? (
            <p className="text-xs text-[var(--sk-muted)] py-2">
              Aucun rendez-vous ni échéance de tâche prévu ce jour.
            </p>
          ) : (
            <div className="space-y-2">
              {selectedBucket.events.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[var(--sk-bg)] border-l-3 border-[#B94A3E]"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-[var(--sk-ink)]">{ev.title}</p>
                    <p className="text-xs text-[var(--sk-muted)]">
                      {ev.startTime ? `${ev.startTime}${ev.endTime ? ` – ${ev.endTime}` : ''}` : 'Toute la journée'}
                      {ev.location ? ` · ${ev.location}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteEvent(ev.id)}
                    className="p-1 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                    aria-label="Supprimer l’événement"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
              {selectedBucket.tasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]"
                >
                  <button
                    type="button"
                    onClick={() => onEditTask(t)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                  >
                    <p className="text-sm font-medium text-[var(--sk-ink)] truncate">{t.title}</p>
                    <p className="text-xs text-[var(--sk-muted)]">
                      Échéance · {t.project} · {formatMinutesFr(t.durationMin)}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartTunnel(t)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-md border border-[var(--sk-border)] hover:border-[#B94A3E] cursor-pointer"
                  >
                    <Crosshair className="w-3.5 h-3.5 text-[#B94A3E]" />
                    Tunnel
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        <form
          onSubmit={handleAddEvent}
          className="lg:col-span-5 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 sm:p-5 space-y-3"
        >
          <h3 className="text-sm font-semibold">Ajouter un rendez-vous ce jour</h3>
          <input
            type="text"
            required
            value={evTitle}
            onChange={(e) => setEvTitle(e.target.value)}
            placeholder="Ex. Médecin, réunion d’équipe, sport…"
            className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
          />
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-[var(--sk-muted)] mb-0.5">Début</label>
              <input
                type="time"
                value={evStart}
                onChange={(e) => setEvStart(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-[var(--sk-muted)] mb-0.5">Fin</label>
              <input
                type="time"
                value={evEnd}
                onChange={(e) => setEvEnd(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </div>
          </div>
          <input
            type="text"
            value={evLoc}
            onChange={(e) => setEvLoc(e.target.value)}
            placeholder="Lieu ou lien (optionnel)"
            className="w-full px-3 py-2 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
          />
          <button
            type="submit"
            className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Ajouter à l’agenda
          </button>
        </form>
      </div>
    </div>
  );
}

/* ========================================================================= */
/* 2. KANBAN BOARD VIEW                                                      */
/* ========================================================================= */

const KANBAN_COLS: TaskStatus[] = ['todo', 'doing', 'waiting', 'done'];

interface KanbanViewProps {
  tasks: CockpitTask[];
  onMoveStatus: (taskId: string, nextStatus: TaskStatus) => void;
  onEditTask: (task: CockpitTask) => void;
  onStartTunnel: (task: CockpitTask) => void;
  onNewTask: () => void;
}

export function KanbanView({
  tasks,
  onMoveStatus,
  onEditTask,
  onStartTunnel,
  onNewTask,
}: KanbanViewProps) {
  const [projectFilter, setProjectFilter] = useState('all');
  const [energyFilter, setEnergyFilter] = useState<'all' | TaskEnergy>('all');
  const [maxDuration, setMaxDuration] = useState<number | null>(null);

  const projects = useMemo(
    () => Array.from(new Set(tasks.map((t) => t.project).filter(Boolean))).sort(),
    [tasks],
  );

  const filtered = useMemo(
    () =>
      tasks.filter((t) => {
        if (projectFilter !== 'all' && t.project !== projectFilter) return false;
        if (energyFilter !== 'all' && t.energy !== energyFilter) return false;
        if (maxDuration !== null && t.durationMin > maxDuration) return false;
        return true;
      }),
    [tasks, projectFilter, energyFilter, maxDuration],
  );

  return (
    <div className="space-y-4">
      {/* Calm filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
          >
            <option value="all">Tous les projets</option>
            {projects.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>

          <select
            value={energyFilter}
            onChange={(e) => setEnergyFilter(e.target.value as 'all' | TaskEnergy)}
            className="px-3 py-1.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
          >
            <option value="all">Toute énergie</option>
            <option value="low">Faible énergie</option>
            <option value="medium">Énergie normale</option>
            <option value="high">Focus profond</option>
          </select>

          <div className="inline-flex items-center gap-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] p-0.5 text-xs">
            <span className="px-2 text-[11px] text-[var(--sk-muted)]">J’ai :</span>
            {[null, 15, 30, 60].map((m) => (
              <button
                key={String(m)}
                type="button"
                onClick={() => setMaxDuration(m)}
                className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer ${
                  maxDuration === m
                    ? 'bg-[#B94A3E] text-white'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {m === null ? 'Tout' : `${m} min`}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onNewTask}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          Nouvelle tâche
        </button>
      </div>

      {/* 4 Columns */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
        {KANBAN_COLS.map((col, colIdx) => {
          const colTasks = filtered.filter((t) => t.status === col);
          return (
            <section
              key={col}
              className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)]/70 p-3 space-y-2.5"
            >
              <div className="flex items-center justify-between px-1">
                <h3 className={`text-xs font-bold uppercase tracking-wider ${TASK_STATUS_META[col].accentClass}`}>
                  {TASK_STATUS_META[col].label}
                </h3>
                <span className="text-xs font-mono-tabular text-[var(--sk-muted)]">
                  {colTasks.length}
                </span>
              </div>

              <div className="space-y-2">
                {colTasks.map((t) => (
                  <article
                    key={t.id}
                    className="rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] p-3 space-y-2 shadow-2xs"
                  >
                    <button
                      type="button"
                      onClick={() => onEditTask(t)}
                      className="text-left w-full cursor-pointer"
                    >
                      <p className={`text-sm font-medium leading-snug ${col === 'done' ? 'line-through text-[var(--sk-muted)]' : 'text-[var(--sk-ink)]'}`}>
                        {t.title}
                      </p>
                    </button>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--sk-muted)]">
                      <span>{t.project}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">{formatMinutesFr(t.durationMin)}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded border text-[10px] ${TASK_ENERGY_META[t.energy].badgeClass}`}
                      >
                        {TASK_ENERGY_META[t.energy].short}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-[var(--sk-border)]">
                      <div className="flex items-center gap-1">
                        {colIdx > 0 && (
                          <button
                            type="button"
                            onClick={() => onMoveStatus(t.id, KANBAN_COLS[colIdx - 1])}
                            className="p-1 rounded border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                            title={`Déplacer vers ${TASK_STATUS_META[KANBAN_COLS[colIdx - 1]].label}`}
                          >
                            <ArrowLeft className="w-3 h-3" />
                          </button>
                        )}
                        {colIdx < KANBAN_COLS.length - 1 && (
                          <button
                            type="button"
                            onClick={() => onMoveStatus(t.id, KANBAN_COLS[colIdx + 1])}
                            className="p-1 rounded border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                            title={`Déplacer vers ${TASK_STATUS_META[KANBAN_COLS[colIdx + 1]].label}`}
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>

                      {col !== 'done' && (
                        <button
                          type="button"
                          onClick={() => onStartTunnel(t)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#B94A3E] hover:underline cursor-pointer"
                        >
                          <Crosshair className="w-3 h-3" />
                          Tunnel
                        </button>
                      )}
                    </div>
                  </article>
                ))}
                {colTasks.length === 0 && (
                  <p className="text-xs text-[var(--sk-muted)] text-center py-6 opacity-70">
                    Vide
                  </p>
                )}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

/* ========================================================================= */
/* 3. EISENHOWER MATRIX VIEW                                                 */
/* ========================================================================= */

interface MatrixViewProps {
  tasks: CockpitTask[];
  onChangeQuadrant: (taskId: string, quadrant: EisenhowerQuadrant) => void;
  onToggleDone: (taskId: string) => void;
  onEditTask: (task: CockpitTask) => void;
  onStartTunnel: (task: CockpitTask) => void;
}

const QUADRANTS: EisenhowerQuadrant[] = ['q1', 'q2', 'q3', 'q4'];

export function MatrixView({
  tasks,
  onChangeQuadrant,
  onToggleDone,
  onEditTask,
  onStartTunnel,
}: MatrixViewProps) {
  const active = useMemo(() => tasks.filter((t) => t.status !== 'done'), [tasks]);

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {QUADRANTS.map((q) => {
        const meta = QUADRANT_META[q];
        const items = active.filter((t) => t.quadrant === q);
        return (
          <section key={q} className={`rounded-xl border p-4 space-y-3 min-h-[220px] ${meta.badgeClass}`}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">{meta.label}</h3>
                <p className="text-xs text-[var(--sk-muted)]">{meta.subtitle}</p>
              </div>
              <span className="text-xs font-mono-tabular text-[var(--sk-muted)]">
                {items.length}
              </span>
            </div>

            {items.length === 0 ? (
              <p className="text-xs text-[var(--sk-muted)] py-6 text-center">
                Aucune tâche dans ce quadrant.
              </p>
            ) : (
              <ul className="space-y-2">
                {items.map((t) => (
                  <li
                    key={t.id}
                    className="rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] p-3 flex items-start justify-between gap-2"
                  >
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <button
                        type="button"
                        onClick={() => onToggleDone(t.id)}
                        className="mt-0.5 text-[var(--sk-muted)] hover:text-emerald-600 cursor-pointer shrink-0"
                        aria-label="Terminer cette tâche"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditTask(t)}
                        className="text-left min-w-0 flex-1 cursor-pointer"
                      >
                        <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                          {t.title}
                        </p>
                        <p className="text-[11px] text-[var(--sk-muted)]">
                          {t.project} · {formatMinutesFr(t.durationMin)}
                        </p>
                      </button>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <select
                        value={t.quadrant}
                        onChange={(e) =>
                          onChangeQuadrant(t.id, e.target.value as EisenhowerQuadrant)
                        }
                        aria-label="Changer de quadrant"
                        className="text-[11px] px-1.5 py-1 rounded border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                      >
                        <option value="q1">Q1</option>
                        <option value="q2">Q2</option>
                        <option value="q3">Q3</option>
                        <option value="q4">Q4</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => onStartTunnel(t)}
                        className="p-1 rounded border border-[var(--sk-border)] text-[#B94A3E] hover:bg-[#B94A3E]/10 cursor-pointer"
                        title="Ouvrir en mode Tunnel"
                      >
                        <Crosshair className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}
    </div>
  );
}

/* ========================================================================= */
/* 4. CALM REVIEW VIEW (7-Day Stats, Habit Grid, Focus Logs, Plume Export)   */
/* ========================================================================= */

interface ReviewViewProps {
  tasks: CockpitTask[];
  habits: CockpitHabit[];
  focusLogs: FocusSessionLog[];
  reflections: DailyReflection[];
  onOpenShutdown: () => void;
  onNotify: (msg: string) => void;
  onOpenPlume: () => void;
}

export function ReviewView({
  tasks,
  habits,
  focusLogs,
  reflections,
  onOpenShutdown,
  onNotify,
  onOpenPlume,
}: ReviewViewProps) {
  const today = getLocalDateStamp();
  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysToStamp(today, i - 6)),
    [today],
  );
  const cutoffMs = Date.now() - 7 * 86400_000;

  const doneLast7 = useMemo(
    () => tasks.filter((t) => t.status === 'done' && (t.completedAt ?? 0) >= cutoffMs),
    [tasks, cutoffMs],
  );

  const focusMinLast7 = useMemo(
    () =>
      focusLogs
        .filter((l) => l.completedAt >= cutoffMs)
        .reduce((acc, l) => acc + l.minutes, 0),
    [focusLogs, cutoffMs],
  );

  const habitStats = useMemo(() => {
    let totalChecks = 0;
    for (const h of habits) {
      for (const day of last7Days) {
        if (h.completedDates.includes(day)) totalChecks += 1;
      }
    }
    return totalChecks;
  }, [habits, last7Days]);

  const handleExportToPlume = async () => {
    const lines = [
      `# Bilan de la semaine — Cockpit (${today})`,
      '',
      `- **Tâches terminées (7 j) :** ${doneLast7.length}`,
      `- **Temps de focus cumulé :** ${formatMinutesFr(focusMinLast7)}`,
      `- **Routines validées (7 j) :** ${habitStats}`,
      '',
      '## Tâches accomplies récemment',
      ...(doneLast7.length > 0
        ? doneLast7.map((t) => `- ${t.title} (${t.project})`)
        : ['- Aucune tâche terminée sur les 7 derniers jours.']),
      '',
      '## Notes de fin de journée',
      ...(reflections.length > 0
        ? reflections.slice(0, 7).map((r) => `- **${r.date}** : ${r.winNote || 'Journée bouclée'}`)
        : ['- Aucune note enregistrée.']),
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/markdown;charset=utf-8' });
    sendToAppInbox({
      sourceAppId: 'cockpit',
      targetAppId: 'plume',
      file: blob,
      name: `bilan-cockpit-${today}.md`,
      note: 'Bilan hebdomadaire Cockpit',
    });
    onNotify('Bilan hebdomadaire envoyé dans Plume.');
    onOpenPlume();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[var(--sk-ink)]">
            Revue d’activité (7 derniers jours)
          </h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Un regard calme et factuel sur votre rythme, sans pression.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenShutdown}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
          >
            <Moon className="w-3.5 h-3.5" />
            Boucler la journée
          </button>
          <button
            type="button"
            onClick={() => void handleExportToPlume()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5" />
            Exporter vers Plume
          </button>
        </div>
      </div>

      {/* 3 Calm Tabular Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5">
          <p className="text-xs text-[var(--sk-muted)]">Tâches accomplies (7 j)</p>
          <p className="text-3xl font-bold font-mono-tabular mt-1 text-[var(--sk-ink)]">
            {doneLast7.length}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5">
          <p className="text-xs text-[var(--sk-muted)]">Sessions focus cumulées (7 j)</p>
          <p className="text-3xl font-bold font-mono-tabular mt-1 text-[#B94A3E]">
            {formatMinutesFr(focusMinLast7)}
          </p>
        </div>
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5">
          <p className="text-xs text-[var(--sk-muted)]">Routines validées (7 j)</p>
          <p className="text-3xl font-bold font-mono-tabular mt-1 text-[#176B5E]">
            {habitStats}
          </p>
        </div>
      </div>

      {/* 7-Day Habit Consistency Grid */}
      <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3 overflow-x-auto">
        <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
          Régularité des routines (7 derniers jours)
        </h3>
        {habits.length === 0 ? (
          <p className="text-xs text-[var(--sk-muted)]">Aucune routine créée pour l’instant.</p>
        ) : (
          <table className="w-full text-xs">
            <thead>
              <tr className="text-[var(--sk-muted)] border-b border-[var(--sk-border)]">
                <th className="text-left py-2 pr-4 font-medium">Routine</th>
                {last7Days.map((day) => (
                  <th key={day} className="text-center py-2 px-2 font-mono-tabular font-normal">
                    {new Date(`${day}T12:00:00`).toLocaleDateString('fr-FR', { weekday: 'short' })}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--sk-border)]">
              {habits.map((h) => (
                <tr key={h.id}>
                  <td className="py-2.5 pr-4 font-medium text-[var(--sk-ink)]">{h.title}</td>
                  {last7Days.map((day) => {
                    const done = h.completedDates.includes(day);
                    return (
                      <td key={day} className="text-center py-2.5 px-2">
                        <span
                          className={`inline-flex w-5 h-5 rounded items-center justify-center ${
                            done
                              ? 'bg-[#176B5E] text-white'
                              : 'bg-[var(--sk-surface-muted)] text-transparent'
                          }`}
                        >
                          <Check className="w-3 h-3" />
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {/* Bottom 2 columns: Reflections + Recent Focus Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
          <h3 className="text-sm font-semibold">Journal de fin de journée</h3>
          {reflections.length === 0 ? (
            <p className="text-xs text-[var(--sk-muted)]">
              Utilisez « Boucler la journée » le soir pour garder une trace calme de vos avancées.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {reflections.slice(0, 8).map((r) => (
                <li
                  key={r.date}
                  className="p-3 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] space-y-1"
                >
                  <div className="flex items-center justify-between text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                    <span>{new Date(`${r.date}T12:00:00`).toLocaleDateString('fr-FR')}</span>
                    <span>
                      {r.completedTasksCount} tâche(s) · {formatMinutesFr(r.focusMinutes)}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--sk-ink)] leading-relaxed">
                    {r.winNote || 'Journée clôturée.'}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
          <h3 className="text-sm font-semibold">Dernières sessions focus</h3>
          {focusLogs.length === 0 ? (
            <p className="text-xs text-[var(--sk-muted)]">
              Vos sessions Pomodoro, minuteurs et séquences terminées apparaîtront ici.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--sk-border)]">
              {focusLogs.slice(0, 10).map((log) => (
                <li key={log.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-[var(--sk-ink)] truncate">
                      {log.taskTitle || 'Session focus libre'}
                    </p>
                    <p className="text-[11px] text-[var(--sk-muted)] font-mono-tabular">
                      {new Date(`${log.date}T12:00:00`).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#B94A3E] shrink-0">
                    <Clock className="w-3 h-3" />
                    {formatMinutesFr(log.minutes)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
