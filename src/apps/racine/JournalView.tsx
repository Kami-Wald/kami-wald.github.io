import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  FileDown,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  computeCorrelations,
  computeCycleSummary,
  diffDaysIso,
  formatFullFrDate,
  formatHours,
  formatShortFrDate,
  todayIso,
} from './storage';
import {
  DEFAULT_FACTORS,
  DEFAULT_SYMPTOMS,
  FLOW_LABELS,
  INTAKE_SLOT_LABELS,
  type DailyEntry,
  type FlowLevel,
  type RacineProfile,
  type RacineSectionId,
  type SymptomLog,
} from './types';

interface JournalViewProps {
  profile: RacineProfile;
  discreet: boolean;
  onUpdateProfile: (updater: (prev: RacineProfile) => RacineProfile) => void;
  onNavigate: (section: RacineSectionId) => void;
}

/** Crisp inline SVG sparkline with soft sage gradient fill (Style 2 Atelier Santé) */
function Sparkline({
  values,
  id,
  accent = '#4F7E68',
}: {
  values: number[];
  id: string;
  accent?: string;
}) {
  if (values.length < 2) {
    return (
      <div className="h-11 flex items-center text-[11px] text-[var(--sk-muted)]">
        Courbe dès 2 mesures
      </div>
    );
  }
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 180;
  const h = 44;
  const padY = 5;

  const points = values.map((v, idx) => {
    const x = (idx / (values.length - 1)) * w;
    const y = h - padY - ((v - min) / span) * (h - padY * 2);
    return { x, y };
  });

  // Smooth cubic curve path
  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const midX = ((prev.x + curr.x) / 2).toFixed(1);
    d += ` C ${midX} ${prev.y.toFixed(1)}, ${midX} ${curr.y.toFixed(1)}, ${curr.x.toFixed(1)} ${curr.y.toFixed(1)}`;
  }

  const areaD = `${d} L ${w} ${h} L 0 ${h} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-11 overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={`spark-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={accent} stopOpacity="0.22" />
          <stop offset="100%" stopColor={accent} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      <path d={areaD} fill={`url(#spark-${id})`} />
      <path d={d} fill="none" stroke={accent} strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const SCALE_LABELS = ['Très bas', 'Bas', 'Moyen', 'Bon', 'Excellent'];

export function JournalView({
  profile,
  discreet,
  onUpdateProfile,
  onNavigate,
}: JournalViewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(todayIso());
  const [newFactor, setNewFactor] = useState('');
  const [symptomPicker, setSymptomPicker] = useState(DEFAULT_SYMPTOMS[0]);
  const [customSymptomName, setCustomSymptomName] = useState('');
  const [symptomIntensity, setSymptomIntensity] = useState<1 | 2 | 3 | 4 | 5>(3);
  const [symptomZone, setSymptomZone] = useState('');
  const [newQuestionText, setNewQuestionText] = useState('');

  const blurClass = discreet ? 'blur-md select-none transition-[filter] duration-150' : '';

  const sortedEntries = useMemo(
    () => [...profile.entries].sort((a, b) => a.date.localeCompare(b.date)),
    [profile.entries],
  );

  const currentEntry: DailyEntry = useMemo(() => {
    const found = profile.entries.find((e) => e.date === selectedDate);
    if (found) return found;
    return {
      id: `ent-${selectedDate}`,
      date: selectedDate,
      energy: 3,
      mood: 3,
      sleepQuality: 3,
      sleepHours: 7.5,
      factors: [],
      symptoms: [],
      note: '',
      updatedAt: new Date().toISOString(),
    };
  }, [profile.entries, selectedDate]);

  const upsertEntry = (patch: Partial<DailyEntry>) => {
    onUpdateProfile((prev) => {
      const idx = prev.entries.findIndex((e) => e.date === selectedDate);
      const base: DailyEntry =
        idx >= 0
          ? prev.entries[idx]
          : {
              id: `ent-${selectedDate}`,
              date: selectedDate,
              energy: 3,
              mood: 3,
              sleepQuality: 3,
              sleepHours: 7.5,
              factors: [],
              symptoms: [],
              note: '',
              updatedAt: new Date().toISOString(),
            };
      const next: DailyEntry = { ...base, ...patch, updatedAt: new Date().toISOString() };
      const entries =
        idx >= 0
          ? prev.entries.map((e, i) => (i === idx ? next : e))
          : [...prev.entries, next];
      return { ...prev, entries };
    });
  };

  // Top 4 KPI cards (Atelier Santé Structuré)
  const sleepValues = sortedEntries.slice(-10).map((e) => e.sleepHours);
  const energyValues = sortedEntries.slice(-10).map((e) => e.energy);
  const latestEntry = sortedEntries[sortedEntries.length - 1];

  const bpVitals = useMemo(
    () =>
      profile.vitals
        .filter((v) => v.type === 'blood_pressure')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [profile.vitals],
  );
  const weightVitals = useMemo(
    () =>
      profile.vitals
        .filter((v) => v.type === 'weight')
        .sort((a, b) => a.date.localeCompare(b.date)),
    [profile.vitals],
  );
  const latestBp = bpVitals[bpVitals.length - 1];
  const latestWeight = weightVitals[weightVitals.length - 1];

  // Active treatments reference (read-only, no daily intake tracking for safety)
  const activeTreatments = useMemo(
    () => profile.treatments.filter((t) => t.active),
    [profile.treatments],
  );
  const today = todayIso();

  // Next renewal alert
  const nearestRenewal = useMemo(() => {
    const withRenewal = activeTreatments
      .filter((t) => t.renewalDate)
      .map((t) => ({
        treatment: t,
        daysLeft: diffDaysIso(today, t.renewalDate!),
      }))
      .sort((a, b) => a.daysLeft - b.daysLeft);
    return withRenewal[0] ?? null;
  }, [activeTreatments, today]);

  // Strongest local correlation
  const topCorrelations = useMemo(
    () => computeCorrelations(profile.entries, 60).slice(0, 2),
    [profile.entries],
  );

  // Next upcoming appointment
  const nextAppointment = useMemo(() => {
    return (
      profile.appointments
        .filter((a) => !a.completed && a.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date))[0] ?? null
    );
  }, [profile.appointments, today]);

  // Cycle summary (if enabled)
  const cycleSummary = useMemo(
    () => (profile.modules.cycle ? computeCycleSummary(profile.entries) : null),
    [profile.entries, profile.modules.cycle],
  );

  const allFactors = useMemo(
    () => Array.from(new Set([...DEFAULT_FACTORS, ...profile.customFactors])),
    [profile.customFactors],
  );
  const allSymptoms = useMemo(
    () => Array.from(new Set([...DEFAULT_SYMPTOMS, ...profile.customSymptoms])),
    [profile.customSymptoms],
  );

  const toggleFactor = (factor: string) => {
    const exists = currentEntry.factors.includes(factor);
    const factors = exists
      ? currentEntry.factors.filter((f) => f !== factor)
      : [...currentEntry.factors, factor];
    upsertEntry({ factors });
  };

  const handleAddCustomFactor = () => {
    const clean = newFactor.trim();
    if (!clean) return;
    onUpdateProfile((prev) => ({
      ...prev,
      customFactors: prev.customFactors.includes(clean)
        ? prev.customFactors
        : [...prev.customFactors, clean],
    }));
    if (!currentEntry.factors.includes(clean)) {
      upsertEntry({ factors: [...currentEntry.factors, clean] });
    }
    setNewFactor('');
  };

  const handleAddSymptom = () => {
    const name = (customSymptomName.trim() || symptomPicker).trim();
    if (!name) return;
    const newSym: SymptomLog = {
      id: `sym-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      name,
      intensity: symptomIntensity,
      zone: symptomZone.trim() || undefined,
    };
    if (customSymptomName.trim() && !allSymptoms.includes(name)) {
      onUpdateProfile((prev) => ({
        ...prev,
        customSymptoms: [...prev.customSymptoms, name],
      }));
    }
    upsertEntry({ symptoms: [...currentEntry.symptoms, newSym] });
    setCustomSymptomName('');
    setSymptomZone('');
  };

  const removeSymptom = (id: string) => {
    upsertEntry({ symptoms: currentEntry.symptoms.filter((s) => s.id !== id) });
  };

  const shiftDate = (delta: number) => {
    const d = new Date(`${selectedDate}T12:00:00`);
    d.setDate(d.getDate() + delta);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate(),
    ).padStart(2, '0')}`;
    setSelectedDate(iso);
  };

  const handleQuickAddQuestion = () => {
    const clean = newQuestionText.trim();
    if (!clean || !nextAppointment) return;
    onUpdateProfile((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) =>
        a.id === nextAppointment.id
          ? {
              ...a,
              questions: [
                ...a.questions,
                { id: `q-${Date.now()}`, text: clean, asked: false },
              ],
            }
          : a,
      ),
    }));
    setNewQuestionText('');
  };

  const toggleQuestionAsked = (appointmentId: string, questionId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      appointments: prev.appointments.map((a) =>
        a.id === appointmentId
          ? {
              ...a,
              questions: a.questions.map((q) =>
                q.id === questionId ? { ...q, asked: !q.asked } : q,
              ),
            }
          : a,
      ),
    }));
  };

  return (
    <div className="space-y-6">
      {/* Row 1: 4 Crisp Sparkline KPI Cards (Style 2 Atelier Santé Structuré) */}
      <section aria-label="Repères santé rapides" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('trends')}
          className="text-left rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 hover:border-[var(--sk-accent)] transition-colors cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[var(--sk-muted)]">
            <span className="font-medium text-[var(--sk-ink)]">Sommeil</span>
            <span className="font-mono-tabular">10 derniers j.</span>
          </div>
          <div className={blurClass}>
            <Sparkline values={sleepValues} id="sleep" />
            <div className="pt-1 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tracking-tight font-mono-tabular">
                {latestEntry ? formatHours(latestEntry.sleepHours) : '—'}
              </span>
              <span className="text-xs text-[var(--sk-muted)]">
                Qualité {latestEntry ? `${latestEntry.sleepQuality}/5` : '—'}
              </span>
            </div>
          </div>
        </button>

        {profile.modules.bloodPressure ? (
          <button
            type="button"
            onClick={() => onNavigate('trends')}
            className="text-left rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 hover:border-[var(--sk-accent)] transition-colors cursor-pointer space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--sk-muted)]">
              <span className="font-medium text-[var(--sk-ink)]">Tension</span>
              <span className="font-mono-tabular">
                {latestBp ? formatShortFrDate(latestBp.date) : 'mmHg'}
              </span>
            </div>
            <div className={blurClass}>
              <Sparkline values={bpVitals.slice(-10).map((v) => v.value)} id="bp" />
              <div className="pt-1 flex items-baseline justify-between">
                <span className="text-2xl font-semibold tracking-tight font-mono-tabular">
                  {latestBp ? `${latestBp.value}/${latestBp.secondaryValue ?? '—'}` : '—'}
                </span>
                <span className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                  {latestBp?.pulse ? `${latestBp.pulse} bpm` : 'mmHg'}
                </span>
              </div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('treatments')}
            className="text-left rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 hover:border-[var(--sk-accent)] transition-colors cursor-pointer space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--sk-muted)]">
              <span className="font-medium text-[var(--sk-ink)]">Traitements</span>
              <span className="font-mono-tabular">Mémo</span>
            </div>
            <div className={blurClass}>
              <div className="h-11 flex items-center text-xs text-[var(--sk-muted)]">
                Posologies &amp; renouvellements
              </div>
              <div className="pt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight font-mono-tabular">
                  {activeTreatments.length}
                </span>
                <span className="text-xs text-[var(--sk-muted)]">en cours</span>
              </div>
            </div>
          </button>
        )}

        {profile.modules.weight ? (
          <button
            type="button"
            onClick={() => onNavigate('trends')}
            className="text-left rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 hover:border-[var(--sk-accent)] transition-colors cursor-pointer space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--sk-muted)]">
              <span className="font-medium text-[var(--sk-ink)]">Poids</span>
              <span className="font-mono-tabular">
                {latestWeight ? formatShortFrDate(latestWeight.date) : 'kg'}
              </span>
            </div>
            <div className={blurClass}>
              <Sparkline values={weightVitals.slice(-10).map((v) => v.value)} id="weight" />
              <div className="pt-1 flex items-baseline gap-1.5">
                <span className="text-2xl font-semibold tracking-tight font-mono-tabular">
                  {latestWeight ? latestWeight.value.toFixed(1).replace('.', ',') : '—'}
                </span>
                <span className="text-sm text-[var(--sk-muted)]">kg</span>
              </div>
            </div>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onNavigate('dossier')}
            className="text-left rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 hover:border-[var(--sk-accent)] transition-colors cursor-pointer space-y-2"
          >
            <div className="flex items-center justify-between text-xs text-[var(--sk-muted)]">
              <span className="font-medium text-[var(--sk-ink)]">Dossier local</span>
              <span className="font-mono-tabular">Coffre</span>
            </div>
            <div className={blurClass}>
              <div className="h-11 flex items-center text-xs text-[var(--sk-muted)]">
                Ordonnances, bilans & vaccins
              </div>
              <div className="pt-1 flex items-baseline gap-2">
                <span className="text-2xl font-semibold tracking-tight font-mono-tabular">
                  {profile.documents.length + profile.labResults.length}
                </span>
                <span className="text-xs text-[var(--sk-muted)]">éléments classés</span>
              </div>
            </div>
          </button>
        )}

        <button
          type="button"
          onClick={() => onNavigate('trends')}
          className="text-left rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-4 hover:border-[var(--sk-accent)] transition-colors cursor-pointer space-y-2"
        >
          <div className="flex items-center justify-between text-xs text-[var(--sk-muted)]">
            <span className="font-medium text-[var(--sk-ink)]">Énergie</span>
            <span className="font-mono-tabular">Humeur {latestEntry ? `${latestEntry.mood}/5` : '—'}</span>
          </div>
          <div className={blurClass}>
            <Sparkline values={energyValues} id="energy" />
            <div className="pt-1 flex items-baseline justify-between">
              <span className="text-2xl font-semibold tracking-tight font-mono-tabular">
                {latestEntry ? `${latestEntry.energy}/5` : '—'}
              </span>
              <span className="text-xs text-[var(--sk-muted)]">
                {latestEntry ? SCALE_LABELS[latestEntry.energy - 1] : 'Aucune saisie'}
              </span>
            </div>
          </div>
        </button>
      </section>

      {/* Row 2: 3 Structured Insight & Action Cards (Exact Style 2 layout) */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Traitements en cours (mémo de référence uniquement) */}
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Traitements en cours</h3>
              <button
                type="button"
                onClick={() => onNavigate('treatments')}
                className="text-xs text-[var(--sk-accent)] hover:underline cursor-pointer whitespace-nowrap"
              >
                Gérer
              </button>
            </div>

            <div className={`divide-y divide-[var(--sk-border)] ${blurClass}`}>
              {activeTreatments.length === 0 ? (
                <p className="text-xs text-[var(--sk-muted)] py-3">
                  Aucun traitement renseigné.
                </p>
              ) : (
                activeTreatments.slice(0, 5).map((treatment) => (
                  <div
                    key={treatment.id}
                    className="py-2 first:pt-0 flex items-baseline justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[var(--sk-ink)] truncate">
                        {treatment.name}{' '}
                        <span className="text-xs font-normal text-[var(--sk-muted)]">
                          {treatment.dosage}
                        </span>
                      </p>
                      <p className="text-[11px] text-[var(--sk-muted)] truncate">
                        {treatment.frequency}
                      </p>
                    </div>
                    <span className="text-xs text-[var(--sk-muted)] font-mono-tabular shrink-0">
                      {treatment.slots.map((s) => INTAKE_SLOT_LABELS[s]).join(' · ')}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--sk-border)] flex items-center justify-between text-xs">
            <span className="text-[var(--sk-muted)]">Prochain renouvellement</span>
            <span className={`font-mono-tabular font-medium ${blurClass}`}>
              {nearestRenewal
                ? nearestRenewal.daysLeft <= 0
                  ? `${nearestRenewal.treatment.name} · échu`
                  : `${nearestRenewal.treatment.name} · J-${nearestRenewal.daysLeft}`
                : 'Aucun prévu'}
            </span>
          </div>
        </div>

        {/* Card 2: Détecteur doux de corrélations */}
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-medium text-[var(--sk-muted)]">
                Corrélation locale observée
              </h3>
              <Sparkles className="w-4 h-4 text-[var(--sk-accent)] shrink-0" />
            </div>

            <div className={blurClass}>
              {topCorrelations.length > 0 ? (
                <div className="space-y-2 pt-1">
                  <p className="font-display text-xl font-semibold tracking-tight leading-snug text-[var(--sk-ink)]">
                    {topCorrelations[0].symptom}
                    <span className="block text-[var(--sk-accent)]">
                      &amp; {topCorrelations[0].factor}
                    </span>
                  </p>
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed font-mono-tabular">
                    Présent {topCorrelations[0].symptomOnFactorDays} fois sur{' '}
                    {topCorrelations[0].daysWithFactor} jours ({topCorrelations[0].rateWithFactor}{' '}
                    % vs {topCorrelations[0].rateWithoutFactor} % sans ce facteur) · Intensité moy.{' '}
                    {topCorrelations[0].avgIntensityWithFactor}/5
                  </p>
                </div>
              ) : (
                <div className="py-3 space-y-1.5">
                  <p className="text-sm font-medium text-[var(--sk-ink)]">
                    En attente de quelques saisies
                  </p>
                  <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                    Dès que tu notes tes facteurs et symptômes sur quelques jours, Racine repère ici
                    les schémas qui reviennent (100 % hors ligne).
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--sk-border)] flex items-center justify-between text-xs">
            <span className="text-[var(--sk-muted)]">Observation personnelle · sans IA</span>
            <button
              type="button"
              onClick={() => onNavigate('trends')}
              className="inline-flex items-center gap-1 font-medium text-[var(--sk-accent)] hover:underline cursor-pointer whitespace-nowrap"
            >
              <span>Explorer</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Card 3: Préparation du prochain rendez-vous */}
        <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Préparer le rendez-vous</h3>
              <button
                type="button"
                onClick={() => onNavigate('appointments')}
                className="text-xs text-[var(--sk-accent)] hover:underline cursor-pointer whitespace-nowrap"
              >
                Tous les RDV
              </button>
            </div>

            <div className={blurClass}>
              {nextAppointment ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] px-3 py-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{nextAppointment.practitioner}</p>
                      <p className="text-xs text-[var(--sk-muted)] font-mono-tabular truncate">
                        {formatShortFrDate(nextAppointment.date)}
                        {nextAppointment.time ? ` · ${nextAppointment.time}` : ''} ·{' '}
                        {nextAppointment.specialty}
                      </p>
                    </div>
                    <Calendar className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                  </div>

                  <div className="space-y-1.5">
                    {nextAppointment.questions.slice(0, 3).map((q) => (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => toggleQuestionAsked(nextAppointment.id, q.id)}
                        className="w-full flex items-start gap-2 text-left text-xs cursor-pointer group"
                      >
                        <span
                          className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                            q.asked
                              ? 'bg-[var(--sk-accent)] border-[var(--sk-accent)] text-white'
                              : 'border-[var(--sk-border-strong)] group-hover:border-[var(--sk-accent)]'
                          }`}
                        >
                          {q.asked && <Check className="w-2.5 h-2.5" strokeWidth={2.5} />}
                        </span>
                        <span className={q.asked ? 'line-through text-[var(--sk-muted)]' : ''}>
                          {q.text}
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={newQuestionText}
                      onChange={(e) => setNewQuestionText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleQuickAddQuestion();
                      }}
                      placeholder="Ajouter une question à poser…"
                      className="flex-1 min-w-0 h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] focus:outline-none focus:border-[var(--sk-accent)]"
                    />
                    <button
                      type="button"
                      onClick={handleQuickAddQuestion}
                      aria-label="Ajouter la question"
                      className="h-8 w-8 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-[var(--sk-muted)] py-3">
                  Aucun rendez-vous à venir. Tu peux en planifier un pour préparer tes questions et
                  ton PDF de synthèse.
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('appointments')}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border-strong)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Générer ma synthèse PDF</span>
          </button>
        </div>
      </section>

      {/* Row 3: Daily 30-Second Check-in + Side Context (Cycle / ICE / Recent Days) */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Daily Check-in Panel (8 cols) */}
        <div className="xl:col-span-8 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 md:p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--sk-border)]">
            <div>
              <p className="text-xs text-[var(--sk-muted)]">Saisie rapide · 30 secondes</p>
              <h2 className="font-display text-lg font-semibold tracking-tight">
                {formatFullFrDate(selectedDate)}
              </h2>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftDate(-1)}
                aria-label="Jour précédent"
                className="w-8 h-8 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <input
                type="date"
                aria-label="Date du journal"
                value={selectedDate}
                onChange={(e) => {
                  if (e.target.value) setSelectedDate(e.target.value);
                }}
                className="h-8 px-2.5 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
              <button
                type="button"
                onClick={() => shiftDate(1)}
                aria-label="Jour suivant"
                className="w-8 h-8 rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              {selectedDate !== today && (
                <button
                  type="button"
                  onClick={() => setSelectedDate(today)}
                  className="h-8 px-2.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                >
                  Aujourd’hui
                </button>
              )}
            </div>
          </div>

          <div className={`space-y-6 ${blurClass}`}>
            {/* Energy, Mood, Sleep Quality + Sleep Hours */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {(
                [
                  { key: 'energy', label: 'Énergie' },
                  { key: 'mood', label: 'Humeur' },
                  { key: 'sleepQuality', label: 'Qualité du sommeil' },
                ] as const
              ).map(({ key, label }) => {
                const value = currentEntry[key];
                return (
                  <div key={key} className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[var(--sk-ink)]">{label}</span>
                      <span className="text-[var(--sk-muted)] font-mono-tabular">
                        {value}/5 · {SCALE_LABELS[value - 1]}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {([1, 2, 3, 4, 5] as const).map((level) => {
                        const active = value === level;
                        return (
                          <button
                            key={level}
                            type="button"
                            onClick={() => upsertEntry({ [key]: level })}
                            className={`h-9 rounded-lg text-xs font-mono-tabular font-medium border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                                : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[var(--sk-accent)]'
                            }`}
                          >
                            {level}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--sk-ink)]">Durée de sommeil</span>
                  <span className="font-mono-tabular font-semibold text-[var(--sk-accent)]">
                    {formatHours(currentEntry.sleepHours)}
                  </span>
                </div>
                <div className="flex items-center gap-3 h-9">
                  <input
                    type="range"
                    min={2}
                    max={12}
                    step={0.25}
                    aria-label="Durée de sommeil en heures"
                    value={currentEntry.sleepHours}
                    onChange={(e) => upsertEntry({ sleepHours: Number(e.target.value) })}
                    className="flex-1 accent-[var(--sk-accent)] cursor-pointer"
                  />
                  <span className="text-xs font-mono-tabular text-[var(--sk-muted)] w-12 text-right">
                    {currentEntry.sleepHours.toFixed(2).replace('.00', '')} h
                  </span>
                </div>
              </div>
            </div>

            {/* Optional Menstrual Cycle flow selector */}
            {profile.modules.cycle && (
              <div className="pt-4 border-t border-[var(--sk-border)] space-y-2.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--sk-ink)] inline-flex items-center gap-1.5">
                    <Droplets className="w-3.5 h-3.5 text-[var(--sk-accent)]" />
                    <span>Cycle menstruel (flux du jour)</span>
                  </span>
                  {currentEntry.flow && (
                    <button
                      type="button"
                      onClick={() => upsertEntry({ flow: undefined })}
                      className="text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
                    >
                      Effacer
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(FLOW_LABELS) as FlowLevel[]).map((level) => {
                    const active = currentEntry.flow === level;
                    return (
                      <button
                        key={level}
                        type="button"
                        onClick={() => upsertEntry({ flow: active ? undefined : level })}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                            : 'border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)]'
                        }`}
                      >
                        {FLOW_LABELS[level]}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Factors of the day */}
            <div className="pt-4 border-t border-[var(--sk-border)] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--sk-ink)]">
                  Facteurs du jour (utiles pour les corrélations)
                </span>
                <span className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                  {currentEntry.factors.length} sélectionné(s)
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {allFactors.map((factor) => {
                  const active = currentEntry.factors.includes(factor);
                  return (
                    <button
                      key={factor}
                      type="button"
                      onClick={() => toggleFactor(factor)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                          : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] hover:border-[var(--sk-accent)]'
                      }`}
                    >
                      {factor}
                    </button>
                  );
                })}
              </div>
              <div className="flex items-center gap-2 max-w-sm">
                <input
                  type="text"
                  value={newFactor}
                  onChange={(e) => setNewFactor(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddCustomFactor();
                  }}
                  placeholder="Créer un facteur perso (ex. Laitages, Pollen)…"
                  className="flex-1 h-8 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] focus:outline-none focus:border-[var(--sk-accent)]"
                />
                <button
                  type="button"
                  onClick={handleAddCustomFactor}
                  className="h-8 px-3 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer whitespace-nowrap"
                >
                  Ajouter
                </button>
              </div>
            </div>

            {/* Symptoms of the day */}
            <div className="pt-4 border-t border-[var(--sk-border)] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--sk-ink)]">
                  Symptômes ressentis ce jour
                </span>
                <span className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                  {currentEntry.symptoms.length} noté(s)
                </span>
              </div>

              {currentEntry.symptoms.length > 0 && (
                <div className="divide-y divide-[var(--sk-border)] border border-[var(--sk-border)] rounded-lg bg-[var(--sk-bg)]">
                  {currentEntry.symptoms.map((sym) => (
                    <div
                      key={sym.id}
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-[var(--sk-ink)]">
                          {sym.name}
                          {sym.zone ? (
                            <span className="text-[var(--sk-muted)] font-normal">
                              {' '}
                              · {sym.zone}
                            </span>
                          ) : null}
                        </p>
                        {sym.note && <p className="text-[var(--sk-muted)] mt-0.5">{sym.note}</p>}
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-tabular font-semibold text-[var(--sk-ink)]">
                          Intensité {sym.intensity}/5
                        </span>
                        <button
                          type="button"
                          onClick={() => removeSymptom(sym.id)}
                          aria-label={`Supprimer ${sym.name}`}
                          className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface)] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <select
                  aria-label="Choisir un symptôme"
                  value={symptomPicker}
                  onChange={(e) => setSymptomPicker(e.target.value)}
                  className="sm:col-span-4 h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                >
                  {allSymptoms.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={customSymptomName}
                  onChange={(e) => setCustomSymptomName(e.target.value)}
                  placeholder="Ou saisir un autre symptôme…"
                  className="sm:col-span-3 h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
                <input
                  type="text"
                  value={symptomZone}
                  onChange={(e) => setSymptomZone(e.target.value)}
                  placeholder="Zone / précision"
                  className="sm:col-span-2 h-9 px-2.5 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                />
                <select
                  aria-label="Intensité du symptôme"
                  value={symptomIntensity}
                  onChange={(e) =>
                    setSymptomIntensity(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)
                  }
                  className="sm:col-span-1 h-9 px-2 text-xs font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                >
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}/5
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddSymptom}
                  className="sm:col-span-2 h-9 px-3 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
                >
                  + Noter
                </button>
              </div>
            </div>

            {/* Free diary note */}
            <div className="pt-4 border-t border-[var(--sk-border)] space-y-2">
              <label htmlFor="racine-daily-note" className="text-xs font-medium text-[var(--sk-ink)]">
                Note libre du jour
              </label>
              <textarea
                id="racine-daily-note"
                rows={2}
                value={currentEntry.note}
                onChange={(e) => upsertEntry({ note: e.target.value })}
                placeholder="Contexte, ressenti, élément déclencheur ou détail utile à retenir…"
                className="w-full px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] focus:outline-none focus:border-[var(--sk-accent)] resize-y"
              />
            </div>
          </div>
        </div>

        {/* Right Column (4 cols): Cycle Summary (if on) + ICE Mini-Preview + Recent Days */}
        <div className="xl:col-span-4 space-y-4">
          {profile.modules.cycle && cycleSummary && (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Suivi du cycle</h3>
                <Droplets className="w-4 h-4 text-[var(--sk-accent)]" />
              </div>
              <div className={`space-y-1.5 text-xs ${blurClass}`}>
                {cycleSummary.lastPeriodStart ? (
                  <>
                    <p className="text-base font-semibold font-mono-tabular text-[var(--sk-ink)]">
                      Jour {cycleSummary.dayOfCycle ?? '—'} ·{' '}
                      <span className="text-[var(--sk-accent)] font-normal">
                        {cycleSummary.phaseLabel}
                      </span>
                    </p>
                    <p className="text-[var(--sk-muted)] font-mono-tabular">
                      Dernier début : {formatShortFrDate(cycleSummary.lastPeriodStart)} · Durée moy.{' '}
                      {cycleSummary.averageCycleLength ?? 28} j.
                    </p>
                    {cycleSummary.nextEstimatedStart && (
                      <p className="text-[var(--sk-muted)] font-mono-tabular">
                        Prochaine fenêtre estimée :{' '}
                        <span className="text-[var(--sk-ink)] font-medium">
                          {formatShortFrDate(cycleSummary.nextEstimatedStart)}
                        </span>
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-[var(--sk-muted)] leading-relaxed">
                    Indique un flux dans le journal du jour pour estimer ton cycle localement (zéro
                    suivi externe).
                  </p>
                )}
              </div>
            </div>
          )}

          {/* ICE Quick Card */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold inline-flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                <span>Repères Urgence (ICE)</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('emergency')}
                className="text-xs text-[var(--sk-accent)] hover:underline cursor-pointer"
              >
                Ouvrir
              </button>
            </div>
            <div className={`space-y-1.5 text-xs ${blurClass}`}>
              <p className="text-[var(--sk-muted)]">
                Groupe sanguin :{' '}
                <span className="font-mono-tabular font-semibold text-[var(--sk-ink)]">
                  {profile.emergency.bloodGroup || 'Inconnu'}
                </span>
              </p>
              <p className="text-[var(--sk-muted)]">
                Allergies :{' '}
                <span className="text-[var(--sk-ink)]">
                  {profile.emergency.allergies || 'Non renseignées'}
                </span>
              </p>
              <p className="text-[var(--sk-muted)]">
                Contact ICE :{' '}
                <span className="text-[var(--sk-ink)] font-medium">
                  {profile.emergency.icePrimary.name
                    ? `${profile.emergency.icePrimary.name} · ${profile.emergency.icePrimary.phone}`
                    : 'À compléter'}
                </span>
              </p>
            </div>
          </div>

          {/* Recent Journal Days */}
          <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Jours récents</h3>
              <span className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                {profile.entries.length} saisie(s)
              </span>
            </div>
            <div className={`divide-y divide-[var(--sk-border)] max-h-80 overflow-y-auto ${blurClass}`}>
              {[...profile.entries]
                .sort((a, b) => b.date.localeCompare(a.date))
                .slice(0, 10)
                .map((entry) => {
                  const isSelected = entry.date === selectedDate;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => setSelectedDate(entry.date)}
                      className={`w-full py-2.5 px-2 text-left rounded-lg transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--sk-surface-muted)]'
                          : 'hover:bg-[var(--sk-bg)]'
                      }`}
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-[var(--sk-ink)]">
                          {formatShortFrDate(entry.date)}
                        </span>
                        <span className="font-mono-tabular text-[var(--sk-muted)]">
                          {formatHours(entry.sleepHours)} · Énergie {entry.energy}/5
                        </span>
                      </div>
                      {entry.symptoms.length > 0 && (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5 truncate">
                          {entry.symptoms.map((s) => `${s.name} (${s.intensity}/5)`).join(' · ')}
                        </p>
                      )}
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
