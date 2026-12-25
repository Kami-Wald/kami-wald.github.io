import { getRecordsByApp, putRecord } from '../../core/storage';
import {
  DEFAULT_MODULES,
  PROFILE_COLORS,
  type CorrelationInsight,
  type CycleSummary,
  type DailyEntry,
  type RacineProfile,
  type RacineStore,
} from './types';

const COLLECTION = 'racine_state';
const RECORD_ID = 'main';

export function todayIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function offsetDateIso(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function addMonthsIso(iso: string, months: number): string {
  const [y, m, day] = iso.split('-').map(Number);
  if (!y || !m || !day) return todayIso();
  const d = new Date(y, m - 1 + months, day);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const a = new Date(`${fromIso}T12:00:00`);
  const b = new Date(`${toIso}T12:00:00`);
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function formatShortFrDate(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

export function formatFullFrDate(iso: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const date = new Date(y, m - 1, d);
  const str = date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export function formatHours(hours: number): string {
  const whole = Math.floor(hours);
  const mins = Math.round((hours - whole) * 60);
  return mins === 0 ? `${whole}h` : `${whole}h${String(mins).padStart(2, '0')}`;
}

export function createEmptyProfile(name: string, relation: string, colorIndex = 0): RacineProfile {
  return {
    id: `prof-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name,
    relation,
    color: PROFILE_COLORS[colorIndex % PROFILE_COLORS.length],
    modules: { ...DEFAULT_MODULES },
    customFactors: [],
    customSymptoms: [],
    entries: [],
    treatments: [],
    adherence: {},
    vitals: [],
    labResults: [],
    documents: [],
    vaccines: [],
    prevention: [
      { id: `prev-dent-${Date.now()}`, title: 'Contrôle dentiste', intervalMonths: 12 },
      { id: `prev-bilan-${Date.now()}`, title: 'Bilan sanguin annuel', intervalMonths: 12 },
      { id: `prev-opht-${Date.now()}`, title: 'Contrôle ophtalmologue', intervalMonths: 24 },
    ],
    appointments: [],
    emergency: {
      fullName: name === 'Moi' ? '' : name,
      birthDate: '',
      bloodGroup: 'Inconnu',
      allergies: '',
      conditions: '',
      vitalTreatmentsNote: '',
      primaryDoctor: '',
      primaryDoctorPhone: '',
      icePrimary: { name: '', relation: '', phone: '' },
      iceSecondary: { name: '', relation: '', phone: '' },
      socialSecurityNumber: '',
      mutuelleName: '',
      mutuelleNumber: '',
      organDonorNote: '',
      extraNotes: '',
    },
    updatedAt: new Date().toISOString(),
  };
}

function buildStarterStore(): RacineStore {
  const today = todayIso();
  const profileId = 'prof-moi';

  // 14 days of realistic, gentle starter entries so sparklines & correlations immediately shine
  const starterEntries: DailyEntry[] = [
    {
      id: 'ent-13',
      date: offsetDateIso(-13),
      energy: 4,
      mood: 4,
      sleepQuality: 4,
      sleepHours: 7.5,
      factors: ['Sport / Marche', 'Bien hydraté'],
      symptoms: [],
      note: 'Bonne reprise de la semaine, marche de 35 minutes.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'ent-11',
      date: offsetDateIso(-11),
      energy: 2,
      mood: 3,
      sleepQuality: 2,
      sleepHours: 5.5,
      factors: ['Stress élevé', 'Écran tardif', 'Caféine tardive'],
      symptoms: [
        {
          id: 'sym-11',
          name: 'Migraine / Mal de tête',
          intensity: 4,
          zone: 'Tempes',
          note: 'Apparue vers 16h après une nuit courte.',
        },
      ],
      note: 'Journée dense, tension dans la nuque en fin de journée.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'ent-9',
      date: offsetDateIso(-9),
      energy: 4,
      mood: 4,
      sleepQuality: 4,
      sleepHours: 8,
      factors: ['Bien hydraté', 'Repos / Sieste'],
      symptoms: [],
      note: 'Nuit réparatrice, plus de gêne.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'ent-7',
      date: offsetDateIso(-7),
      energy: 3,
      mood: 3,
      sleepQuality: 2,
      sleepHours: 5.75,
      factors: ['Stress élevé', 'Journée chargée'],
      symptoms: [
        {
          id: 'sym-7a',
          name: 'Migraine / Mal de tête',
          intensity: 3,
          zone: 'Front',
        },
        {
          id: 'sym-7b',
          name: 'Douleur nuque / dos',
          intensity: 3,
          zone: 'Cervicales',
        },
      ],
      note: 'Beaucoup de temps assis devant l’écran.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'ent-5',
      date: offsetDateIso(-5),
      energy: 4,
      mood: 5,
      sleepQuality: 4,
      sleepHours: 7.75,
      factors: ['Sport / Marche', 'Bien hydraté'],
      symptoms: [],
      note: 'Très bonne énergie toute la journée.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'ent-3',
      date: offsetDateIso(-3),
      energy: 2,
      mood: 3,
      sleepQuality: 2,
      sleepHours: 5.5,
      factors: ['Stress élevé', 'Écran tardif'],
      symptoms: [
        {
          id: 'sym-3',
          name: 'Migraine / Mal de tête',
          intensity: 4,
          zone: 'Tempes',
          note: 'Calmée après repos au calme et hydratation.',
        },
      ],
      note: 'À mentionner lors du prochain bilan médical.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'ent-1',
      date: offsetDateIso(-1),
      energy: 4,
      mood: 4,
      sleepQuality: 4,
      sleepHours: 7.5,
      factors: ['Sport / Marche', 'Bien hydraté'],
      symptoms: [],
      note: 'Coucher avant 23h, réveil facile.',
      updatedAt: new Date().toISOString(),
    },
    {
      id: 'ent-0',
      date: today,
      energy: 4,
      mood: 4,
      sleepQuality: 4,
      sleepHours: 7.5,
      factors: ['Bien hydraté'],
      symptoms: [],
      note: '',
      updatedAt: new Date().toISOString(),
    },
  ];

  const profile: RacineProfile = {
    id: profileId,
    name: 'Moi',
    relation: 'Personnel',
    color: '#4F7E68',
    modules: { ...DEFAULT_MODULES },
    customFactors: [],
    customSymptoms: [],
    entries: starterEntries,
    treatments: [
      {
        id: 'trt-vitd',
        name: 'Vitamine D3',
        dosage: '1 000 UI',
        slots: ['morning'],
        frequency: 'Tous les jours',
        startDate: offsetDateIso(-45),
        renewalDate: offsetDateIso(18),
        stockDaysLeft: 14,
        prescriber: 'Dr Claire Moreau',
        notes: 'À prendre au petit-déjeuner.',
        active: true,
      },
      {
        id: 'trt-mag',
        name: 'Magnésium bisglycinate',
        dosage: '300 mg',
        slots: ['evening'],
        frequency: 'Cure 2 mois',
        startDate: offsetDateIso(-20),
        renewalDate: offsetDateIso(40),
        stockDaysLeft: 26,
        notes: 'Aide à la détente en fin de journée.',
        active: true,
      },
    ],
    adherence: {
      [`${today}|trt-vitd|morning`]: true,
      [`${offsetDateIso(-1)}|trt-vitd|morning`]: true,
      [`${offsetDateIso(-1)}|trt-mag|evening`]: true,
      [`${offsetDateIso(-2)}|trt-vitd|morning`]: true,
      [`${offsetDateIso(-2)}|trt-mag|evening`]: true,
    },
    vitals: [
      {
        id: 'vit-bp-1',
        date: offsetDateIso(-12),
        time: '08:15',
        type: 'blood_pressure',
        value: 122,
        secondaryValue: 78,
        pulse: 68,
        unit: 'mmHg',
      },
      {
        id: 'vit-bp-2',
        date: offsetDateIso(-6),
        time: '08:20',
        type: 'blood_pressure',
        value: 119,
        secondaryValue: 76,
        pulse: 66,
        unit: 'mmHg',
      },
      {
        id: 'vit-bp-3',
        date: offsetDateIso(-1),
        time: '08:10',
        type: 'blood_pressure',
        value: 118,
        secondaryValue: 75,
        pulse: 65,
        unit: 'mmHg',
      },
      {
        id: 'vit-w-1',
        date: offsetDateIso(-14),
        type: 'weight',
        value: 65.1,
        unit: 'kg',
      },
      {
        id: 'vit-w-2',
        date: offsetDateIso(-7),
        type: 'weight',
        value: 64.6,
        unit: 'kg',
      },
      {
        id: 'vit-w-3',
        date: offsetDateIso(-1),
        type: 'weight',
        value: 64.4,
        unit: 'kg',
      },
    ],
    labResults: [
      {
        id: 'lab-1',
        date: offsetDateIso(-190),
        marker: 'Vitamine D (25-OH)',
        value: 24,
        unit: 'ng/mL',
        refMin: 30,
        refMax: 80,
        labName: 'Labo Centre',
        note: 'Légère insuffisance en sortie d’hiver.',
      },
      {
        id: 'lab-2',
        date: offsetDateIso(-25),
        marker: 'Vitamine D (25-OH)',
        value: 39,
        unit: 'ng/mL',
        refMin: 30,
        refMax: 80,
        labName: 'Labo Centre',
        note: 'Revenu dans la zone optimale.',
      },
      {
        id: 'lab-3',
        date: offsetDateIso(-25),
        marker: 'Ferritine',
        value: 62,
        unit: 'µg/L',
        refMin: 20,
        refMax: 200,
        labName: 'Labo Centre',
      },
      {
        id: 'lab-4',
        date: offsetDateIso(-25),
        marker: 'TSH (Thyroïde)',
        value: 1.85,
        unit: 'mUI/L',
        refMin: 0.4,
        refMax: 4.0,
        labName: 'Labo Centre',
      },
    ],
    documents: [],
    vaccines: [
      {
        id: 'vac-dtp',
        name: 'DTP (Diphtérie, Tétanos, Polio)',
        date: offsetDateIso(-1400),
        nextDueDate: offsetDateIso(2250),
        note: 'Rappel des 25 / 45 ans.',
      },
    ],
    prevention: [
      {
        id: 'prev-dent',
        title: 'Contrôle dentiste',
        intervalMonths: 12,
        lastDoneDate: offsetDateIso(-280),
        nextDueDate: offsetDateIso(85),
        practitioner: 'Cabinet Dentaire du Parc',
      },
      {
        id: 'prev-bilan',
        title: 'Bilan sanguin annuel',
        intervalMonths: 12,
        lastDoneDate: offsetDateIso(-25),
        nextDueDate: offsetDateIso(340),
      },
      {
        id: 'prev-opht',
        title: 'Contrôle ophtalmologue',
        intervalMonths: 24,
        lastDoneDate: offsetDateIso(-610),
        nextDueDate: offsetDateIso(120),
      },
    ],
    appointments: [
      {
        id: 'rdv-next',
        date: offsetDateIso(9),
        time: '10:30',
        practitioner: 'Dr Claire Moreau',
        specialty: 'Médecin généraliste',
        location: '14 rue des Tilleuls',
        phone: '02 98 00 00 00',
        reason: 'Bilan trimestriel & point migraines',
        questions: [
          {
            id: 'q-1',
            text: 'Faire le point sur les migraines liées aux nuits courtes',
            asked: false,
          },
          {
            id: 'q-2',
            text: 'Faut-il poursuivre la Vitamine D au printemps ?',
            asked: false,
          },
          {
            id: 'q-3',
            text: 'Vérifier le résultat de ferritine du dernier bilan',
            asked: false,
          },
        ],
        completed: false,
      },
    ],
    emergency: {
      fullName: '',
      birthDate: '',
      bloodGroup: 'Inconnu',
      allergies: 'Aucune allergie connue (à personnaliser)',
      conditions: '',
      vitalTreatmentsNote: '',
      primaryDoctor: 'Dr Claire Moreau',
      primaryDoctorPhone: '02 98 00 00 00',
      icePrimary: { name: '', relation: '', phone: '' },
      iceSecondary: { name: '', relation: '', phone: '' },
      socialSecurityNumber: '',
      mutuelleName: '',
      mutuelleNumber: '',
      organDonorNote: '',
      extraNotes: '',
    },
    updatedAt: new Date().toISOString(),
  };

  return {
    profiles: [profile],
    activeProfileId: profileId,
  };
}

export async function loadRacineStore(): Promise<RacineStore> {
  const rows = await getRecordsByApp('racine');
  const existing = rows.find((r) => r.collection === COLLECTION && r.id === RECORD_ID)?.data as
    | RacineStore
    | undefined;
  if (existing && Array.isArray(existing.profiles) && existing.profiles.length > 0) {
    return existing;
  }
  const starter = buildStarterStore();
  await putRecord('racine', COLLECTION, RECORD_ID, starter);
  return starter;
}

export async function saveRacineStore(store: RacineStore): Promise<void> {
  await putRecord('racine', COLLECTION, RECORD_ID, store);
}

/**
 * Pure 100% local statistical correlation engine (inspired by Bearable, zero AI/cloud).
 * Compares symptom occurrence rate on days WITH each factor vs days WITHOUT that factor.
 */
export function computeCorrelations(
  entries: DailyEntry[],
  daysWindow: number | null,
  selectedSymptom?: string,
): CorrelationInsight[] {
  const cutoff = daysWindow ? offsetDateIso(-daysWindow) : null;
  const scoped = cutoff ? entries.filter((e) => e.date >= cutoff) : entries;
  if (scoped.length < 3) return [];

  // Derive automatic virtual factors (like Sommeil < 6h or Cycle actif) alongside user factors
  const getFactorsForEntry = (entry: DailyEntry): string[] => {
    const set = new Set(entry.factors);
    if (entry.sleepHours > 0 && entry.sleepHours < 6) {
      set.add('Sommeil < 6 h');
    }
    if (entry.sleepQuality <= 2) {
      set.add('Sommeil agité');
    }
    if (entry.flow) {
      set.add('Période de règles');
    }
    return Array.from(set);
  };

  const symptomNames = new Set<string>();
  const factorNames = new Set<string>();
  for (const e of scoped) {
    for (const s of e.symptoms) symptomNames.add(s.name);
    for (const f of getFactorsForEntry(e)) factorNames.add(f);
  }

  const targetSymptoms = selectedSymptom ? [selectedSymptom] : Array.from(symptomNames);
  const results: CorrelationInsight[] = [];

  for (const symptom of targetSymptoms) {
    for (const factor of factorNames) {
      let withFactor = 0;
      let symWith = 0;
      let intensitySum = 0;
      let withoutFactor = 0;
      let symWithout = 0;

      for (const e of scoped) {
        const hasFactor = getFactorsForEntry(e).includes(factor);
        const matchedSym = e.symptoms.find((s) => s.name === symptom);
        if (hasFactor) {
          withFactor += 1;
          if (matchedSym) {
            symWith += 1;
            intensitySum += matchedSym.intensity;
          }
        } else {
          withoutFactor += 1;
          if (matchedSym) {
            symWithout += 1;
          }
        }
      }

      if (withFactor < 2 || symWith < 1) continue;
      const rateWith = Math.round((symWith / withFactor) * 100);
      const rateWithout = withoutFactor > 0 ? Math.round((symWithout / withoutFactor) * 100) : 0;
      const delta = rateWith - rateWithout;

      if (delta >= 15 || (symWith >= 2 && rateWith >= 50)) {
        results.push({
          symptom,
          factor,
          daysWithFactor: withFactor,
          symptomOnFactorDays: symWith,
          rateWithFactor: rateWith,
          rateWithoutFactor: rateWithout,
          deltaPercent: delta,
          avgIntensityWithFactor: Math.round((intensitySum / symWith) * 10) / 10,
        });
      }
    }
  }

  return results.sort((a, b) => b.deltaPercent - a.deltaPercent || b.rateWithFactor - a.rateWithFactor);
}

/**
 * Computes local menstrual cycle rhythm from entries with `flow` logged.
 */
export function computeCycleSummary(entries: DailyEntry[]): CycleSummary {
  const flowDays = entries
    .filter((e) => Boolean(e.flow))
    .map((e) => e.date)
    .sort();

  if (flowDays.length === 0) {
    return {
      cycleStarts: [],
      averageCycleLength: null,
      lastPeriodStart: null,
      nextEstimatedStart: null,
      dayOfCycle: null,
      phaseLabel: null,
    };
  }

  // Detect start of each new period (gap > 5 days from previous flow day)
  const starts: string[] = [flowDays[0]];
  for (let i = 1; i < flowDays.length; i += 1) {
    if (diffDaysIso(flowDays[i - 1], flowDays[i]) > 5) {
      starts.push(flowDays[i]);
    }
  }

  const lengths: number[] = [];
  for (let i = 1; i < starts.length; i += 1) {
    const gap = diffDaysIso(starts[i - 1], starts[i]);
    if (gap >= 18 && gap <= 45) lengths.push(gap);
  }

  const avg =
    lengths.length > 0 ? Math.round(lengths.reduce((acc, v) => acc + v, 0) / lengths.length) : 28;
  const lastStart = starts[starts.length - 1];
  const dayOfCycle = diffDaysIso(lastStart, todayIso()) + 1;

  const nextDateObj = new Date(`${lastStart}T12:00:00`);
  nextDateObj.setDate(nextDateObj.getDate() + avg);
  const nextEstimatedStart = `${nextDateObj.getFullYear()}-${String(
    nextDateObj.getMonth() + 1,
  ).padStart(2, '0')}-${String(nextDateObj.getDate()).padStart(2, '0')}`;

  let phaseLabel: string | null = null;
  if (dayOfCycle >= 1 && dayOfCycle <= 5) phaseLabel = 'Phase menstruelle';
  else if (dayOfCycle >= 6 && dayOfCycle <= Math.max(12, avg - 16)) phaseLabel = 'Phase folliculaire';
  else if (dayOfCycle > Math.max(12, avg - 16) && dayOfCycle <= avg - 12)
    phaseLabel = 'Fenêtre ovulatoire estimée';
  else if (dayOfCycle > avg - 12 && dayOfCycle <= avg + 4) phaseLabel = 'Phase lutéale';
  else if (dayOfCycle > avg + 4) phaseLabel = 'Nouveau cycle attendu';

  return {
    cycleStarts: starts,
    averageCycleLength: lengths.length > 0 ? avg : null,
    lastPeriodStart: lastStart,
    nextEstimatedStart,
    dayOfCycle: dayOfCycle > 0 ? dayOfCycle : null,
    phaseLabel,
  };
}
