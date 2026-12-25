import { deleteRecord, getRecordsByApp, putRecord } from '../../core/storage';
import type {
  CockpitEvent,
  CockpitHabit,
  CockpitInboxItem,
  CockpitPrefs,
  CockpitSequence,
  CockpitTask,
  DailyReflection,
  FocusSessionLog,
} from './types';

const APP_ID = 'cockpit' as const;

export function makeCockpitId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getLocalDateStamp(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToStamp(stamp: string, days: number): string {
  const base = new Date(`${stamp}T12:00:00`);
  base.setDate(base.getDate() + days);
  return getLocalDateStamp(base);
}

export function formatMinutesFr(totalMinutes: number): string {
  if (totalMinutes <= 0) return '0 min';
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} h`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

export function formatEstimatedFinishTime(totalMinutes: number): string {
  if (totalMinutes <= 0) return '';
  const target = new Date(Date.now() + totalMinutes * 60_000);
  return target.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

export function isHabitScheduledForDate(habit: CockpitHabit, stamp: string): boolean {
  if (!habit.daysOfWeek || habit.daysOfWeek.length === 0) return true;
  const day = new Date(`${stamp}T12:00:00`).getDay();
  return habit.daysOfWeek.includes(day);
}

export const DEFAULT_COCKPIT_PREFS: CockpitPrefs = {
  pomodoroWorkMin: 25,
  pomodoroBreakMin: 5,
  chimeEnabled: true,
  soundMixer: {
    masterVolume: 0.6,
    rain: 0.45,
    brown: 0.35,
    white: 0,
    pink: 0,
    syncWithPomodoro: false,
  },
};

export function createStarterData(): {
  tasks: CockpitTask[];
  inbox: CockpitInboxItem[];
  habits: CockpitHabit[];
  events: CockpitEvent[];
  sequences: CockpitSequence[];
} {
  const today = getLocalDateStamp();
  const tomorrow = addDaysToStamp(today, 1);
  const now = Date.now();

  return {
    tasks: [
      {
        id: 'task-starter-1',
        title: 'Avancer sur mon projet principal pendant 25 min',
        notes: 'Passer en mode Tunnel pour couper toute distraction.',
        firstStep: 'Ouvrir le document et écrire les 3 premiers points.',
        project: 'Travail',
        status: 'doing',
        quadrant: 'q1',
        energy: 'high',
        durationMin: 30,
        dueDate: today,
        scheduledToday: true,
        isDailyPriority: true,
        subtasks: [
          { id: 'st-1', title: 'Définir le résultat attendu', done: true },
          { id: 'st-2', title: 'Lancer une session Pomodoro de 25 min', done: false },
        ],
        createdAt: now - 3600_000,
      },
      {
        id: 'task-starter-2',
        title: 'Trier 5 e-mails ou papiers en attente',
        notes: 'Idéal en moment de baisse d’énergie.',
        firstStep: 'Traiter uniquement les 5 premiers messages.',
        project: 'Administratif',
        status: 'todo',
        quadrant: 'q3',
        energy: 'low',
        durationMin: 15,
        dueDate: today,
        scheduledToday: true,
        isDailyPriority: false,
        subtasks: [],
        createdAt: now - 2400_000,
      },
      {
        id: 'task-starter-3',
        title: 'Préparer les grandes lignes de la semaine prochaine',
        notes: 'Vérifier les rendez-vous et réserver deux créneaux calmes.',
        firstStep: 'Ouvrir l’onglet Agenda et regarder la semaine.',
        project: 'Personnel',
        status: 'todo',
        quadrant: 'q2',
        energy: 'medium',
        durationMin: 20,
        dueDate: tomorrow,
        scheduledToday: false,
        isDailyPriority: false,
        subtasks: [],
        createdAt: now - 1200_000,
      },
    ],
    inbox: [
      {
        id: 'inb-starter-1',
        text: 'Idée rapide : tester le mixeur pluie + bruit brun en mode Tunnel',
        createdAt: now - 600_000,
        source: 'manual',
      },
    ],
    habits: [
      {
        id: 'hab-1',
        title: 'Boire un grand verre d’eau au réveil',
        daysOfWeek: [],
        completedDates: [],
        createdAt: now,
      },
      {
        id: 'hab-2',
        title: '15 min de marche ou d’étirements',
        daysOfWeek: [],
        completedDates: [],
        createdAt: now,
      },
      {
        id: 'hab-3',
        title: 'Boucler ma journée (5 min)',
        daysOfWeek: [1, 2, 3, 4, 5],
        completedDates: [],
        createdAt: now,
      },
    ],
    events: [
      {
        id: 'evt-starter-1',
        title: 'Point calme de planification',
        date: today,
        startTime: '09:30',
        endTime: '10:00',
        location: 'Bureau',
        notes: 'Choisir la priorité unique de la journée.',
        color: '#B94A3E',
      },
    ],
    sequences: [
      {
        id: 'seq-morning',
        name: 'Mise en route du matin (15 min)',
        steps: [
          { id: 'ms-1', label: 'Aérer & préparer une boisson chaude', minutes: 3 },
          { id: 'ms-2', label: 'Vider la boîte de tri rapide', minutes: 5 },
          { id: 'ms-3', label: 'Choisir la priorité unique du jour', minutes: 4 },
          { id: 'ms-4', label: '3 min de respiration calme', minutes: 3 },
        ],
      },
      {
        id: 'seq-tidy',
        name: 'Rangement express (15 min)',
        steps: [
          { id: 'ts-1', label: 'Dégager le bureau / la table', minutes: 5 },
          { id: 'ts-2', label: 'Ranger ce qui traîne à sa place', minutes: 6 },
          { id: 'ts-3', label: 'Coup de propre final', minutes: 4 },
        ],
      },
    ],
  };
}

export interface CockpitWorkspaceData {
  tasks: CockpitTask[];
  inbox: CockpitInboxItem[];
  habits: CockpitHabit[];
  events: CockpitEvent[];
  sequences: CockpitSequence[];
  focusLogs: FocusSessionLog[];
  reflections: DailyReflection[];
  prefs: CockpitPrefs;
}

export async function loadCockpitWorkspace(): Promise<CockpitWorkspaceData> {
  const records = await getRecordsByApp(APP_ID);
  const tasks: CockpitTask[] = [];
  const inbox: CockpitInboxItem[] = [];
  const habits: CockpitHabit[] = [];
  const events: CockpitEvent[] = [];
  const sequences: CockpitSequence[] = [];
  const focusLogs: FocusSessionLog[] = [];
  const reflections: DailyReflection[] = [];
  let prefs: CockpitPrefs = { ...DEFAULT_COCKPIT_PREFS };
  let initialized = false;

  for (const rec of records) {
    if (rec.collection === 'meta' && rec.id === 'initialized') {
      initialized = true;
    } else if (rec.collection === 'tasks') {
      tasks.push(rec.data as CockpitTask);
    } else if (rec.collection === 'inbox') {
      inbox.push(rec.data as CockpitInboxItem);
    } else if (rec.collection === 'habits') {
      habits.push(rec.data as CockpitHabit);
    } else if (rec.collection === 'events') {
      events.push(rec.data as CockpitEvent);
    } else if (rec.collection === 'sequences') {
      sequences.push(rec.data as CockpitSequence);
    } else if (rec.collection === 'focus_logs') {
      focusLogs.push(rec.data as FocusSessionLog);
    } else if (rec.collection === 'reflections') {
      reflections.push(rec.data as DailyReflection);
    } else if (rec.collection === 'prefs' && rec.id === 'main') {
      const saved = rec.data as Partial<CockpitPrefs>;
      prefs = {
        ...DEFAULT_COCKPIT_PREFS,
        ...saved,
        soundMixer: {
          ...DEFAULT_COCKPIT_PREFS.soundMixer,
          ...(saved.soundMixer ?? {}),
        },
      };
    }
  }

  if (!initialized && tasks.length === 0 && habits.length === 0) {
    const starter = createStarterData();
    await Promise.all([
      ...starter.tasks.map((t) => putRecord(APP_ID, 'tasks', t.id, t)),
      ...starter.inbox.map((i) => putRecord(APP_ID, 'inbox', i.id, i)),
      ...starter.habits.map((h) => putRecord(APP_ID, 'habits', h.id, h)),
      ...starter.events.map((e) => putRecord(APP_ID, 'events', e.id, e)),
      ...starter.sequences.map((s) => putRecord(APP_ID, 'sequences', s.id, s)),
      putRecord(APP_ID, 'prefs', 'main', prefs),
      putRecord(APP_ID, 'meta', 'initialized', { done: true, at: Date.now() }),
    ]);
    tasks.push(...starter.tasks);
    inbox.push(...starter.inbox);
    habits.push(...starter.habits);
    events.push(...starter.events);
    sequences.push(...starter.sequences);
  }

  tasks.sort((a, b) => Number(b.isDailyPriority) - Number(a.isDailyPriority) || b.createdAt - a.createdAt);
  inbox.sort((a, b) => b.createdAt - a.createdAt);
  habits.sort((a, b) => a.createdAt - b.createdAt);
  events.sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  focusLogs.sort((a, b) => b.completedAt - a.completedAt);
  reflections.sort((a, b) => b.date.localeCompare(a.date));

  return { tasks, inbox, habits, events, sequences, focusLogs, reflections, prefs };
}

export async function saveCockpitTask(task: CockpitTask): Promise<void> {
  await putRecord(APP_ID, 'tasks', task.id, task);
}
export async function deleteCockpitTask(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'tasks', id);
}

export async function saveCockpitInboxItem(item: CockpitInboxItem): Promise<void> {
  await putRecord(APP_ID, 'inbox', item.id, item);
}
export async function deleteCockpitInboxItem(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'inbox', id);
}

export async function saveCockpitHabit(habit: CockpitHabit): Promise<void> {
  await putRecord(APP_ID, 'habits', habit.id, habit);
}
export async function deleteCockpitHabit(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'habits', id);
}

export async function saveCockpitEvent(event: CockpitEvent): Promise<void> {
  await putRecord(APP_ID, 'events', event.id, event);
}
export async function deleteCockpitEvent(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'events', id);
}

export async function saveCockpitSequence(seq: CockpitSequence): Promise<void> {
  await putRecord(APP_ID, 'sequences', seq.id, seq);
}
export async function deleteCockpitSequence(id: string): Promise<void> {
  await deleteRecord(APP_ID, 'sequences', id);
}

export async function saveFocusLog(log: FocusSessionLog): Promise<void> {
  await putRecord(APP_ID, 'focus_logs', log.id, log);
}

export async function saveDailyReflection(reflection: DailyReflection): Promise<void> {
  await putRecord(APP_ID, 'reflections', reflection.date, reflection);
}

export async function saveCockpitPrefs(prefs: CockpitPrefs): Promise<void> {
  await putRecord(APP_ID, 'prefs', 'main', prefs);
}

/**
 * Standard iCalendar (.ics) Export for Cockpit events and dated tasks.
 */
function escapeIcsText(raw: string): string {
  return (raw ?? '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

export function buildIcsContent(events: CockpitEvent[], tasks: CockpitTask[]): string {
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Skouar//Cockpit//FR',
    'CALSCALE:GREGORIAN',
  ];

  const stampNow = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');

  for (const ev of events) {
    const cleanDate = ev.date.replace(/-/g, '');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${ev.id}@skouar.local`);
    lines.push(`DTSTAMP:${stampNow}`);
    if (ev.startTime) {
      const start = `${cleanDate}T${ev.startTime.replace(':', '')}00`;
      const end = ev.endTime
        ? `${cleanDate}T${ev.endTime.replace(':', '')}00`
        : start;
      lines.push(`DTSTART:${start}`);
      lines.push(`DTEND:${end}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${cleanDate}`);
    }
    lines.push(`SUMMARY:${escapeIcsText(ev.title)}`);
    if (ev.location) lines.push(`LOCATION:${escapeIcsText(ev.location)}`);
    if (ev.notes) lines.push(`DESCRIPTION:${escapeIcsText(ev.notes)}`);
    lines.push('END:VEVENT');
  }

  for (const task of tasks) {
    if (!task.dueDate || task.status === 'done') continue;
    const cleanDate = task.dueDate.replace(/-/g, '');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${task.id}@skouar.local`);
    lines.push(`DTSTAMP:${stampNow}`);
    lines.push(`DTSTART;VALUE=DATE:${cleanDate}`);
    lines.push(`SUMMARY:${escapeIcsText(`[Tâche] ${task.title}`)}`);
    if (task.notes) lines.push(`DESCRIPTION:${escapeIcsText(task.notes)}`);
    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/**
 * Lightweight offline iCalendar (.ics) parser for importing VEVENT items into Cockpit Agenda.
 */
function parseIcsDateValue(raw: string): { date: string; time: string } | null {
  const clean = raw.trim().replace(/Z$/i, '');
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(clean);
  if (!m) return null;
  const date = `${m[1]}-${m[2]}-${m[3]}`;
  const time = m[4] && m[5] ? `${m[4]}:${m[5]}` : '';
  return { date, time };
}

function unescapeIcsText(raw: string): string {
  return raw
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

export function parseIcsEvents(icsText: string): CockpitEvent[] {
  // Unfold folded lines per RFC 5545
  const unfolded = icsText.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '');
  const blocks = unfolded.split('BEGIN:VEVENT').slice(1);
  const imported: CockpitEvent[] = [];

  for (const block of blocks) {
    const endIdx = block.indexOf('END:VEVENT');
    const body = endIdx >= 0 ? block.slice(0, endIdx) : block;
    const lines = body.split(/\r?\n/);

    let summary = '';
    let dtStart = '';
    let dtEnd = '';
    let location = '';
    let description = '';

    for (const line of lines) {
      const colonIdx = line.indexOf(':');
      if (colonIdx === -1) continue;
      const key = line.slice(0, colonIdx).split(';')[0].toUpperCase();
      const val = line.slice(colonIdx + 1);
      if (key === 'SUMMARY') summary = unescapeIcsText(val);
      else if (key === 'DTSTART') dtStart = val;
      else if (key === 'DTEND') dtEnd = val;
      else if (key === 'LOCATION') location = unescapeIcsText(val);
      else if (key === 'DESCRIPTION') description = unescapeIcsText(val);
    }

    const startParsed = parseIcsDateValue(dtStart);
    if (!summary || !startParsed) continue;
    const endParsed = dtEnd ? parseIcsDateValue(dtEnd) : null;

    imported.push({
      id: makeCockpitId('evt'),
      title: summary,
      date: startParsed.date,
      startTime: startParsed.time,
      endTime: endParsed?.time ?? '',
      location,
      notes: description,
      color: '#B94A3E',
    });
  }

  return imported;
}
