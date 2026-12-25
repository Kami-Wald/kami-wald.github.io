import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Inbox,
  Moon,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  addDaysToStamp,
  formatMinutesFr,
  getLocalDateStamp,
  makeCockpitId,
} from './storage';
import {
  DURATION_PRESETS,
  PROJECT_PRESETS,
  QUADRANT_META,
  TASK_ENERGY_META,
  TASK_STATUS_META,
  type CockpitTask,
  type EisenhowerQuadrant,
  type TaskEnergy,
  type TaskStatus,
  type TaskSubtask,
} from './types';

interface TaskModalProps {
  open: boolean;
  task: CockpitTask | null;
  defaultScheduledToday?: boolean;
  defaultDueDate?: string;
  onClose: () => void;
  onSave: (task: CockpitTask) => void;
  onDelete?: (id: string) => void;
}

export function TaskModal({
  open,
  task,
  defaultScheduledToday = true,
  defaultDueDate = '',
  onClose,
  onSave,
  onDelete,
}: TaskModalProps) {
  const [title, setTitle] = useState('');
  const [firstStep, setFirstStep] = useState('');
  const [notes, setNotes] = useState('');
  const [project, setProject] = useState('Personnel');
  const [status, setStatus] = useState<TaskStatus>('todo');
  const [quadrant, setQuadrant] = useState<EisenhowerQuadrant>('q2');
  const [energy, setEnergy] = useState<TaskEnergy>('medium');
  const [durationMin, setDurationMin] = useState(30);
  const [dueDate, setDueDate] = useState('');
  const [scheduledToday, setScheduledToday] = useState(true);
  const [isDailyPriority, setIsDailyPriority] = useState(false);
  const [subtasks, setSubtasks] = useState<TaskSubtask[]>([]);
  const [newSub, setNewSub] = useState('');

  useEffect(() => {
    if (!open) return;
    if (task) {
      setTitle(task.title);
      setFirstStep(task.firstStep);
      setNotes(task.notes);
      setProject(task.project || 'Personnel');
      setStatus(task.status);
      setQuadrant(task.quadrant);
      setEnergy(task.energy);
      setDurationMin(task.durationMin || 15);
      setDueDate(task.dueDate);
      setScheduledToday(task.scheduledToday);
      setIsDailyPriority(task.isDailyPriority);
      setSubtasks(task.subtasks);
    } else {
      setTitle('');
      setFirstStep('');
      setNotes('');
      setProject('Personnel');
      setStatus('todo');
      setQuadrant('q2');
      setEnergy('medium');
      setDurationMin(30);
      setDueDate(defaultDueDate);
      setScheduledToday(defaultScheduledToday);
      setIsDailyPriority(false);
      setSubtasks([]);
    }
    setNewSub('');
  }, [open, task, defaultScheduledToday, defaultDueDate]);

  if (!open) return null;

  const addSubtask = () => {
    const label = newSub.trim();
    if (!label) return;
    setSubtasks((prev) => [...prev, { id: makeCockpitId('sub'), title: label, done: false }]);
    setNewSub('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const saved: CockpitTask = {
      id: task?.id ?? makeCockpitId('task'),
      title: title.trim(),
      firstStep: firstStep.trim(),
      notes: notes.trim(),
      project: project.trim() || 'Personnel',
      status,
      quadrant,
      energy,
      durationMin,
      dueDate,
      scheduledToday: isDailyPriority ? true : scheduledToday,
      isDailyPriority,
      subtasks,
      createdAt: task?.createdAt ?? Date.now(),
      completedAt:
        status === 'done'
          ? task?.completedAt ?? Date.now()
          : undefined,
    };
    onSave(saved);
  };

  const inputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#B94A3E]';
  const labelClass = 'block text-xs font-medium text-[var(--sk-muted)] mb-1';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={task ? 'Modifier la tâche' : 'Nouvelle tâche'}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-3 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--sk-border)] flex items-center justify-between">
          <h2 className="text-base font-semibold text-[var(--sk-ink)]">
            {task ? 'Modifier la tâche' : 'Nouvelle tâche'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 rounded-lg text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-5 space-y-4">
          <div>
            <label className={labelClass}>Intitulé *</label>
            <input
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex. Finaliser la présentation, prendre RDV dentiste…"
              className={inputClass}
            />
          </div>

          <div>
            <label className={labelClass}>
              Premier tout petit pas (anti-procrastination, optionnel)
            </label>
            <input
              type="text"
              value={firstStep}
              onChange={(e) => setFirstStep(e.target.value)}
              placeholder="Ex. Ouvrir le fichier et écrire les 3 titres"
              className={inputClass}
            />
          </div>

          {/* Duration & Energy */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className={labelClass}>Durée estimée</label>
              <div className="flex flex-wrap gap-1">
                {DURATION_PRESETS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDurationMin(m)}
                    className={`px-2 py-1 text-xs font-mono-tabular rounded-md border cursor-pointer ${
                      durationMin === m
                        ? 'border-[#B94A3E] bg-[#B94A3E]/12 text-[#B94A3E] font-semibold'
                        : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                    }`}
                  >
                    {m >= 60 ? `${m / 60}h` : `${m}m`}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className={labelClass}>Niveau d’énergie requis</label>
              <div className="grid grid-cols-3 gap-1">
                {(['low', 'medium', 'high'] as TaskEnergy[]).map((en) => (
                  <button
                    key={en}
                    type="button"
                    onClick={() => setEnergy(en)}
                    className={`py-1.5 text-xs font-medium rounded-md border cursor-pointer ${
                      energy === en
                        ? 'border-[#B94A3E] bg-[#B94A3E]/12 text-[#B94A3E]'
                        : 'border-[var(--sk-border)] text-[var(--sk-muted)]'
                    }`}
                  >
                    {TASK_ENERGY_META[en].short}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Project, Status, Quadrant, Due date */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className={labelClass}>Projet / domaine</label>
              <input
                type="text"
                list="cockpit-projects"
                value={project}
                onChange={(e) => setProject(e.target.value)}
                className={inputClass}
              />
              <datalist id="cockpit-projects">
                {PROJECT_PRESETS.map((p) => (
                  <option key={p} value={p} />
                ))}
              </datalist>
            </div>
            <div>
              <label className={labelClass}>Échéance (apparaît dans l’Agenda)</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass}>Colonne Kanban</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as TaskStatus)}
                className={inputClass}
              >
                {(Object.keys(TASK_STATUS_META) as TaskStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {TASK_STATUS_META[st].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={labelClass}>Matrice d’Eisenhower</label>
              <select
                value={quadrant}
                onChange={(e) => setQuadrant(e.target.value as EisenhowerQuadrant)}
                className={inputClass}
              >
                {(Object.keys(QUADRANT_META) as EisenhowerQuadrant[]).map((q) => (
                  <option key={q} value={q}>
                    {QUADRANT_META[q].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Today & Daily Priority toggles */}
          <div className="flex flex-wrap gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--sk-ink)] cursor-pointer">
              <input
                type="checkbox"
                checked={scheduledToday || isDailyPriority}
                onChange={(e) => setScheduledToday(e.target.checked)}
                className="accent-[#B94A3E]"
              />
              Afficher dans « Aujourd’hui »
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-[#B94A3E] cursor-pointer">
              <input
                type="checkbox"
                checked={isDailyPriority}
                onChange={(e) => {
                  setIsDailyPriority(e.target.checked);
                  if (e.target.checked) setScheduledToday(true);
                }}
                className="accent-[#B94A3E]"
              />
              <Star className="w-3.5 h-3.5" />
              Priorité unique du jour
            </label>
          </div>

          {/* Subtasks */}
          <div className="space-y-2 pt-2 border-t border-[var(--sk-border)]">
            <label className={labelClass}>Sous-tâches ({subtasks.length})</label>
            {subtasks.map((st) => (
              <div key={st.id} className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
                <label className="flex items-center gap-2 flex-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={st.done}
                    onChange={() =>
                      setSubtasks((prev) =>
                        prev.map((x) => (x.id === st.id ? { ...x, done: !x.done } : x)),
                      )
                    }
                    className="accent-[#B94A3E]"
                  />
                  <span className={st.done ? 'line-through text-[var(--sk-muted)]' : ''}>
                    {st.title}
                  </span>
                </label>
                <button
                  type="button"
                  onClick={() => setSubtasks((prev) => prev.filter((x) => x.id !== st.id))}
                  className="text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                type="text"
                value={newSub}
                onChange={(e) => setNewSub(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addSubtask();
                  }
                }}
                placeholder="Ajouter une sous-tâche…"
                className={inputClass}
              />
              <button
                type="button"
                onClick={addSubtask}
                className="px-3 py-2 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div>
            <label className={labelClass}>Notes</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contexte, lien, détails utiles…"
              className={inputClass}
            />
          </div>

          <div className="flex items-center justify-between pt-3 border-t border-[var(--sk-border)]">
            {task && onDelete ? (
              <button
                type="button"
                onClick={() => onDelete(task.id)}
                className="inline-flex items-center gap-1.5 text-xs text-red-600 hover:underline cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Supprimer
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
              >
                {task ? 'Enregistrer' : 'Ajouter la tâche'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ========================================================================= */
/* EVENING SHUTDOWN RITUAL MODAL ("Boucler la journée" en 30 secondes)       */
/* ========================================================================= */

interface ShutdownModalProps {
  open: boolean;
  completedToday: CockpitTask[];
  remainingToday: CockpitTask[];
  focusMinutesToday: number;
  initialWinNote: string;
  onClose: () => void;
  onPostponeTaskToTomorrow: (taskId: string) => void;
  onMoveTaskToInbox: (taskId: string) => void;
  onPostponeAllRemaining: () => void;
  onSaveReflection: (winNote: string) => void;
}

export function ShutdownModal({
  open,
  completedToday,
  remainingToday,
  focusMinutesToday,
  initialWinNote,
  onClose,
  onPostponeTaskToTomorrow,
  onMoveTaskToInbox,
  onPostponeAllRemaining,
  onSaveReflection,
}: ShutdownModalProps) {
  const [winNote, setWinNote] = useState(initialWinNote);

  useEffect(() => {
    if (open) setWinNote(initialWinNote);
  }, [open, initialWinNote]);

  if (!open) return null;

  const tomorrowLabel = new Date(`${addDaysToStamp(getLocalDateStamp(), 1)}T12:00:00`).toLocaleDateString(
    'fr-FR',
    { weekday: 'long', day: 'numeric', month: 'long' },
  );

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveReflection(winNote.trim());
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Boucler la journée"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[var(--sk-border)] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Moon className="w-4 h-4 text-[#B94A3E]" />
            <h2 className="text-base font-semibold">Boucler la journée</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleFinish} className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Today's wins */}
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3.5 rounded-lg bg-emerald-600/[0.06] border border-emerald-600/25">
              <p className="text-[11px] text-[var(--sk-muted)]">Tâches accomplies</p>
              <p className="text-2xl font-bold font-mono-tabular text-emerald-700 dark:text-emerald-400">
                {completedToday.length}
              </p>
            </div>
            <div className="p-3.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]">
              <p className="text-[11px] text-[var(--sk-muted)]">Temps focus cumulé</p>
              <p className="text-2xl font-bold font-mono-tabular text-[var(--sk-ink)]">
                {formatMinutesFr(focusMinutesToday)}
              </p>
            </div>
          </div>

          {/* Remaining today tasks */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sk-muted)]">
                Reste d’aujourd’hui ({remainingToday.length})
              </h3>
              {remainingToday.length > 0 && (
                <button
                  type="button"
                  onClick={onPostponeAllRemaining}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#B94A3E] hover:underline cursor-pointer"
                >
                  <span>Tout reporter à demain</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {remainingToday.length === 0 ? (
              <div className="p-3.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="w-4 h-4" />
                <span>Plus rien en suspens pour aujourd’hui. Esprit libre !</span>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {remainingToday.map((t) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)] text-xs"
                  >
                    <span className="truncate font-medium">{t.title}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onPostponeTaskToTomorrow(t.id)}
                        title={`Reporter au ${tomorrowLabel}`}
                        className="px-2 py-1 rounded border border-[var(--sk-border)] hover:border-[#B94A3E] cursor-pointer"
                      >
                        Demain
                      </button>
                      <button
                        type="button"
                        onClick={() => onMoveTaskToInbox(t.id)}
                        title="Renvoyer dans la boîte de tri"
                        className="p-1 rounded border border-[var(--sk-border)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                      >
                        <Inbox className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* 1-line daily reflection */}
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--sk-muted)]">
              Une petite note positive du jour (enregistrée dans Revue)
            </label>
            <textarea
              rows={2}
              value={winNote}
              onChange={(e) => setWinNote(e.target.value)}
              placeholder="Ce qui a bien avancé, une petite victoire, un ressenti…"
              className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#B94A3E]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[var(--sk-border)]">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] cursor-pointer"
            >
              Plus tard
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[#B94A3E] text-white hover:opacity-95 cursor-pointer"
            >
              Clôturer la journée
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
