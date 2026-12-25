import { useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Camera,
  CheckCircle2,
  ClipboardList,
  Plus,
  Scale,
  Stethoscope,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { compressPetImage, formatPetWeight, makeSuricateId } from './storage';
import {
  CARE_EVENT_LABELS,
  FOOD_MEMO_META,
  OBSERVATION_CATEGORY_LABELS,
  type CareEventType,
  type FoodMemoCategory,
  type ObservationCategory,
  type PetCareEvent,
  type PetObservation,
  type PetProfile,
  type PetWeightEntry,
} from './types';

interface CareAndFoodViewProps {
  pet: PetProfile;
  onUpdatePet: (next: PetProfile) => void;
}

const FOOD_ORDER: FoodMemoCategory[] = ['loves', 'moderation', 'treats', 'forbidden'];

function getDueStatus(nextDueDate?: string): { label: string; className: string } | null {
  if (!nextDueDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(`${nextDueDate}T00:00:00`);
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return {
      label: `En retard (${Math.abs(diffDays)} j)`,
      className: 'bg-red-500/12 text-red-700 dark:text-red-400 border-red-500/25',
    };
  }
  if (diffDays <= 30) {
    return {
      label: diffDays === 0 ? 'Aujourd’hui' : `Dans ${diffDays} j`,
      className: 'bg-amber-500/12 text-amber-700 dark:text-amber-400 border-amber-500/25',
    };
  }
  return {
    label: `Prévu le ${new Date(`${nextDueDate}T12:00:00`).toLocaleDateString('fr-FR')}`,
    className: 'bg-[var(--sk-surface-muted)] text-[var(--sk-muted)] border-[var(--sk-border)]',
  };
}

export function CareAndFoodView({ pet, onUpdatePet }: CareAndFoodViewProps) {
  const [activeTab, setActiveTab] = useState<'health' | 'food'>('health');

  // Guidelines state
  const [newGuideline, setNewGuideline] = useState('');

  // Care event form
  const [careDate, setCareDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [careType, setCareType] = useState<CareEventType>('vaccine');
  const [careTitle, setCareTitle] = useState('');
  const [careNextDue, setCareNextDue] = useState('');
  const [carePlace, setCarePlace] = useState(pet.vetName || '');
  const [careNotes, setCareNotes] = useState('');

  // Weight form
  const [weightDate, setWeightDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [weightValue, setWeightValue] = useState('');
  const [weightNote, setWeightNote] = useState('');

  // Observation form
  const obsPhotoRef = useRef<HTMLInputElement>(null);
  const [obsDate, setObsDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [obsCat, setObsCat] = useState<ObservationCategory>('behavior');
  const [obsTitle, setObsTitle] = useState('');
  const [obsDetails, setObsDetails] = useState('');
  const [obsPhoto, setObsPhoto] = useState<string | undefined>(undefined);

  // Food Memo inputs
  const [foodInputs, setFoodInputs] = useState<Record<FoodMemoCategory, string>>({
    loves: '',
    moderation: '',
    treats: '',
    forbidden: '',
  });

  const patchPet = (partial: Partial<PetProfile>) => {
    onUpdatePet({ ...pet, ...partial, updatedAt: Date.now() });
  };

  // --- Handlers ---
  const addGuideline = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newGuideline.trim();
    if (!text) return;
    patchPet({ guidelines: [...pet.guidelines, text] });
    setNewGuideline('');
  };

  const removeGuideline = (idx: number) => {
    patchPet({ guidelines: pet.guidelines.filter((_, i) => i !== idx) });
  };

  const addCareEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!careTitle.trim()) return;
    const item: PetCareEvent = {
      id: makeSuricateId('care'),
      date: careDate,
      type: careType,
      title: careTitle.trim(),
      nextDueDate: careNextDue || undefined,
      vetOrPlace: carePlace.trim() || undefined,
      notes: careNotes.trim(),
    };
    patchPet({ careEvents: [item, ...pet.careEvents] });
    setCareTitle('');
    setCareNextDue('');
    setCareNotes('');
  };

  const removeCareEvent = (id: string) => {
    patchPet({ careEvents: pet.careEvents.filter((c) => c.id !== id) });
  };

  const addWeight = (e: React.FormEvent) => {
    e.preventDefault();
    const numeric = Number.parseFloat(weightValue.replace(',', '.'));
    if (!Number.isFinite(numeric) || numeric <= 0) return;
    const entry: PetWeightEntry = {
      id: makeSuricateId('wt'),
      date: weightDate,
      value: numeric,
      note: weightNote.trim() || undefined,
    };
    patchPet({ weights: [...pet.weights, entry] });
    setWeightValue('');
    setWeightNote('');
  };

  const removeWeight = (id: string) => {
    patchPet({ weights: pet.weights.filter((w) => w.id !== id) });
  };

  const handleObsPhoto = async (file: File | undefined) => {
    if (!file) return;
    try {
      const url = await compressPetImage(file);
      setObsPhoto(url);
    } catch {
      // Ignore invalid image silently
    }
  };

  const addObservation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!obsTitle.trim()) return;
    const obs: PetObservation = {
      id: makeSuricateId('obs'),
      date: obsDate,
      category: obsCat,
      title: obsTitle.trim(),
      details: obsDetails.trim(),
      photoDataUrl: obsPhoto,
    };
    patchPet({ observations: [obs, ...pet.observations] });
    setObsTitle('');
    setObsDetails('');
    setObsPhoto(undefined);
  };

  const removeObservation = (id: string) => {
    patchPet({ observations: pet.observations.filter((o) => o.id !== id) });
  };

  const addFoodItem = (cat: FoodMemoCategory) => {
    const val = foodInputs[cat].trim();
    if (!val) return;
    const existing = pet.foodMemo[cat];
    if (existing.some((x) => x.toLowerCase() === val.toLowerCase())) {
      setFoodInputs((prev) => ({ ...prev, [cat]: '' }));
      return;
    }
    patchPet({
      foodMemo: {
        ...pet.foodMemo,
        [cat]: [...existing, val],
      },
    });
    setFoodInputs((prev) => ({ ...prev, [cat]: '' }));
  };

  const removeFoodItem = (cat: FoodMemoCategory, idx: number) => {
    patchPet({
      foodMemo: {
        ...pet.foodMemo,
        [cat]: pet.foodMemo[cat].filter((_, i) => i !== idx),
      },
    });
  };

  // --- Sorted derived data ---
  const sortedWeightsAsc = [...pet.weights].sort((a, b) => a.date.localeCompare(b.date));
  const sortedWeightsDesc = [...sortedWeightsAsc].reverse();
  const sortedCare = [...pet.careEvents].sort((a, b) => b.date.localeCompare(a.date));
  const sortedObs = [...pet.observations].sort((a, b) => b.date.localeCompare(a.date));

  const latestWeight = sortedWeightsDesc[0];
  const prevWeight = sortedWeightsDesc[1];
  const weightDelta =
    latestWeight && prevWeight ? latestWeight.value - prevWeight.value : null;

  // SVG Chart computation
  const chartW = 540;
  const chartH = 156;
  const padX = 28;
  const padY = 20;
  const chartValues = sortedWeightsAsc.map((w) => w.value);
  const minW = chartValues.length ? Math.min(...chartValues) : 0;
  const maxW = chartValues.length ? Math.max(...chartValues) : 1;
  const spanW = maxW - minW || Math.max(1, maxW * 0.1);

  const chartPoints = sortedWeightsAsc.map((w, i) => {
    const x =
      sortedWeightsAsc.length === 1
        ? chartW / 2
        : padX + (i / (sortedWeightsAsc.length - 1)) * (chartW - padX * 2);
    const y = chartH - padY - ((w.value - minW) / spanW) * (chartH - padY * 2);
    return { x, y, entry: w };
  });

  const inputClass =
    'w-full px-3 py-2 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)] focus:outline-none focus:border-[#6B5494]';

  return (
    <div className="space-y-6">
      {/* Sub-navigation switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sk-border)] pb-3">
        <div className="inline-flex rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] p-1">
          <button
            type="button"
            onClick={() => setActiveTab('health')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === 'health'
                ? 'bg-[#6B5494] text-white'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <Stethoscope className="w-4 h-4" />
            Soins, Poids & Observations
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('food')}
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 text-sm font-medium rounded-md transition-colors cursor-pointer ${
              activeTab === 'food'
                ? 'bg-[#6B5494] text-white'
                : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
            }`}
          >
            <Utensils className="w-4 h-4" />
            Repas, Consignes & Mémo aliments
          </button>
        </div>
        <p className="text-xs text-[var(--sk-muted)]">
          Tout est sauvegardé automatiquement en local pour <strong>{pet.name}</strong>.
        </p>
      </div>

      {/* Consignes & Réflexes importants — always visible at top of Food tab OR highlighted in Health */}
      <section className="rounded-xl border border-amber-500/30 bg-amber-500/[0.04] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
              Consignes & réflexes importants
            </h3>
          </div>
          <span className="text-xs text-[var(--sk-muted)]">
            Mis en avant automatiquement dans la Fiche de garde
          </span>
        </div>

        {pet.guidelines.length > 0 ? (
          <ul className="space-y-2">
            {pet.guidelines.map((g, idx) => (
              <li
                key={`${idx}-${g.slice(0, 12)}`}
                className="flex items-start justify-between gap-3 rounded-lg bg-[var(--sk-surface)] border border-[var(--sk-border)] px-3.5 py-2.5 text-sm text-[var(--sk-ink)]"
              >
                <span className="leading-relaxed">{g}</span>
                <button
                  type="button"
                  onClick={() => removeGuideline(idx)}
                  className="text-[var(--sk-muted)] hover:text-red-600 p-0.5 shrink-0 cursor-pointer"
                  aria-label="Supprimer cette consigne"
                >
                  <X className="w-4 h-4" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-[var(--sk-muted)]">
            Ajoutez vos réflexes essentiels (ex. filtrer l’eau, sortir la verdure du frigo 15 min avant, ne pas ouvrir telle fenêtre…).
          </p>
        )}

        <form onSubmit={addGuideline} className="flex gap-2">
          <input
            type="text"
            value={newGuideline}
            onChange={(e) => setNewGuideline(e.target.value)}
            placeholder="Ajouter une consigne importante..."
            className={inputClass}
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Ajouter
          </button>
        </form>
      </section>

      {activeTab === 'health' ? (
        <div className="space-y-6">
          {/* Weight Curve + Logger */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Scale className="w-4 h-4 text-[#6B5494]" />
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">Suivi du poids</h3>
              </div>
              {latestWeight && (
                <div className="flex items-center gap-3 text-sm">
                  <span className="font-semibold text-[var(--sk-ink)]">
                    Dernier : {formatPetWeight(latestWeight.value, pet.weightUnit)}
                  </span>
                  {weightDelta !== null && (
                    <span
                      className={`text-xs font-medium ${
                        weightDelta === 0
                          ? 'text-[var(--sk-muted)]'
                          : weightDelta > 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      ({weightDelta > 0 ? '+' : ''}
                      {formatPetWeight(weightDelta, pet.weightUnit)})
                    </span>
                  )}
                </div>
              )}
            </div>

            {sortedWeightsAsc.length > 0 ? (
              <div className="rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)] p-3">
                <svg
                  viewBox={`0 0 ${chartW} ${chartH}`}
                  className="w-full h-40 overflow-visible"
                  role="img"
                  aria-label="Courbe d'évolution du poids"
                >
                  {/* Grid lines */}
                  <line
                    x1={padX}
                    y1={padY}
                    x2={chartW - padX}
                    y2={padY}
                    stroke="currentColor"
                    strokeOpacity={0.1}
                    strokeDasharray="3 3"
                  />
                  <line
                    x1={padX}
                    y1={chartH - padY}
                    x2={chartW - padX}
                    y2={chartH - padY}
                    stroke="currentColor"
                    strokeOpacity={0.1}
                  />
                  {/* Polyline */}
                  {chartPoints.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="#6B5494"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={chartPoints.map((p) => `${p.x},${p.y}`).join(' ')}
                    />
                  )}
                  {/* Dots */}
                  {chartPoints.map((p) => (
                    <g key={p.entry.id}>
                      <circle cx={p.x} cy={p.y} r={4.5} fill="#6B5494" />
                      <title>
                        {p.entry.date} : {formatPetWeight(p.entry.value, pet.weightUnit)}
                      </title>
                    </g>
                  ))}
                  {/* Min / Max text */}
                  <text
                    x={padX}
                    y={13}
                    fontSize="10"
                    fill="currentColor"
                    fillOpacity={0.55}
                  >
                    Max : {formatPetWeight(maxW, pet.weightUnit)}
                  </text>
                  <text
                    x={padX}
                    y={chartH - 4}
                    fontSize="10"
                    fill="currentColor"
                    fillOpacity={0.55}
                  >
                    Min : {formatPetWeight(minW, pet.weightUnit)}
                  </text>
                </svg>
              </div>
            ) : (
              <p className="text-xs text-[var(--sk-muted)]">
                Enregistrez une première pesée pour démarrer la courbe d’évolution.
              </p>
            )}

            <form onSubmit={addWeight} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-3">
                <input
                  type="date"
                  value={weightDate}
                  onChange={(e) => setWeightDate(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="number"
                  step={pet.weightUnit === 'kg' ? '0.01' : '1'}
                  min="0"
                  value={weightValue}
                  onChange={(e) => setWeightValue(e.target.value)}
                  placeholder={`Poids (${pet.weightUnit})`}
                  className={inputClass}
                  required
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={weightNote}
                  onChange={(e) => setWeightNote(e.target.value)}
                  placeholder="Note optionnelle (ex. après visite)"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full h-full px-3 py-2 text-sm font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 cursor-pointer"
                >
                  Ajouter
                </button>
              </div>
            </form>

            {sortedWeightsDesc.length > 0 && (
              <div className="divide-y divide-[var(--sk-border)] border-t border-[var(--sk-border)] pt-1">
                {sortedWeightsDesc.slice(0, 6).map((w) => (
                  <div
                    key={w.id}
                    className="flex items-center justify-between py-2 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs text-[var(--sk-muted)] tabular-nums shrink-0">
                        {new Date(`${w.date}T12:00:00`).toLocaleDateString('fr-FR')}
                      </span>
                      <span className="font-medium text-[var(--sk-ink)] tabular-nums">
                        {formatPetWeight(w.value, pet.weightUnit)}
                      </span>
                      {w.note && (
                        <span className="text-xs text-[var(--sk-muted)] truncate">
                          {w.note}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => removeWeight(w.id)}
                      className="text-[var(--sk-muted)] hover:text-red-600 p-1 cursor-pointer"
                      aria-label="Supprimer cette pesée"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Care Events & Reminders */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#6B5494]" />
              <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                Carnet de soins & prochains rappels
              </h3>
            </div>

            <form
              onSubmit={addCareEvent}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]"
            >
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-[var(--sk-muted)] mb-1">Type</label>
                <select
                  value={careType}
                  onChange={(e) => setCareType(e.target.value as CareEventType)}
                  className={inputClass}
                >
                  {(Object.keys(CARE_EVENT_LABELS) as CareEventType[]).map((k) => (
                    <option key={k} value={k}>
                      {CARE_EVENT_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-5">
                <label className="block text-[11px] text-[var(--sk-muted)] mb-1">Intitulé *</label>
                <input
                  type="text"
                  required
                  value={careTitle}
                  onChange={(e) => setCareTitle(e.target.value)}
                  placeholder="Ex. Rappel Typhus-Coryza, Pipette antipuces..."
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[var(--sk-muted)] mb-1">Date faite</label>
                <input
                  type="date"
                  value={careDate}
                  onChange={(e) => setCareDate(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-[var(--sk-muted)] mb-1">Prochain rappel</label>
                <input
                  type="date"
                  value={careNextDue}
                  onChange={(e) => setCareNextDue(e.target.value)}
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={carePlace}
                  onChange={(e) => setCarePlace(e.target.value)}
                  placeholder="Clinique / lieu (optionnel)"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  value={careNotes}
                  onChange={(e) => setCareNotes(e.target.value)}
                  placeholder="Notes, n° de lot, réaction..."
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full px-3 py-2 text-sm font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 cursor-pointer"
                >
                  Enregistrer
                </button>
              </div>
            </form>

            {sortedCare.length > 0 ? (
              <div className="divide-y divide-[var(--sk-border)]">
                {sortedCare.map((c) => {
                  const due = getDueStatus(c.nextDueDate);
                  return (
                    <div
                      key={c.id}
                      className="py-3 flex flex-wrap items-start justify-between gap-3"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-[#6B5494]">
                            {CARE_EVENT_LABELS[c.type]}
                          </span>
                          <span className="text-sm font-semibold text-[var(--sk-ink)]">
                            {c.title}
                          </span>
                          {due && (
                            <span
                              className={`text-[11px] font-medium px-2 py-0.5 rounded border ${due.className}`}
                            >
                              Rappel : {due.label}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-[var(--sk-muted)]">
                          Fait le {new Date(`${c.date}T12:00:00`).toLocaleDateString('fr-FR')}
                          {c.vetOrPlace ? ` · ${c.vetOrPlace}` : ''}
                          {c.notes ? ` · ${c.notes}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeCareEvent(c.id)}
                        className="text-[var(--sk-muted)] hover:text-red-600 p-1 cursor-pointer"
                        aria-label="Supprimer ce soin"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[var(--sk-muted)]">
                Aucun soin enregistré pour l’instant.
              </p>
            )}
          </section>

          {/* Observation Journal (Vet Notes) */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-[#6B5494]" />
                <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                  Journal d’observations (pour le vétérinaire)
                </h3>
              </div>
              <span className="text-xs text-[var(--sk-muted)]">
                Inclus dans la Synthèse vétérinaire
              </span>
            </div>

            <form
              onSubmit={addObservation}
              className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 p-3.5 rounded-lg bg-[var(--sk-bg)] border border-[var(--sk-border)]"
            >
              <div className="sm:col-span-3">
                <select
                  value={obsCat}
                  onChange={(e) => setObsCat(e.target.value as ObservationCategory)}
                  className={inputClass}
                >
                  {(Object.keys(OBSERVATION_CATEGORY_LABELS) as ObservationCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {OBSERVATION_CATEGORY_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-6">
                <input
                  type="text"
                  required
                  value={obsTitle}
                  onChange={(e) => setObsTitle(e.target.value)}
                  placeholder="Observation (ex. Moins d’appétit ce matin, éternuements...)"
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-3">
                <input
                  type="date"
                  value={obsDate}
                  onChange={(e) => setObsDate(e.target.value)}
                  className={inputClass}
                  required
                />
              </div>
              <div className="sm:col-span-8">
                <input
                  type="text"
                  value={obsDetails}
                  onChange={(e) => setObsDetails(e.target.value)}
                  placeholder="Contexte, durée, détails utiles pour la consultation..."
                  className={inputClass}
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  onClick={() => obsPhotoRef.current?.click()}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                >
                  <Camera className="w-3.5 h-3.5" />
                  {obsPhoto ? 'Photo OK' : 'Photo'}
                </button>
                <input
                  ref={obsPhotoRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => void handleObsPhoto(e.target.files?.[0])}
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="submit"
                  className="w-full px-3 py-2 text-sm font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 cursor-pointer"
                >
                  Noter
                </button>
              </div>
            </form>

            {sortedObs.length > 0 ? (
              <div className="space-y-3">
                {sortedObs.map((o) => (
                  <div
                    key={o.id}
                    className="flex items-start justify-between gap-3 p-3.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  >
                    <div className="flex gap-3 min-w-0">
                      {o.photoDataUrl && (
                        <img
                          src={o.photoDataUrl}
                          alt={o.title}
                          className="w-16 h-16 rounded-lg object-cover border border-[var(--sk-border)] shrink-0"
                        />
                      )}
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs text-[var(--sk-muted)] tabular-nums">
                            {new Date(`${o.date}T12:00:00`).toLocaleDateString('fr-FR')}
                          </span>
                          <span className="text-xs font-medium text-[#6B5494]">
                            {OBSERVATION_CATEGORY_LABELS[o.category]}
                          </span>
                          <span className="text-sm font-semibold text-[var(--sk-ink)]">
                            {o.title}
                          </span>
                        </div>
                        {o.details && (
                          <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                            {o.details}
                          </p>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeObservation(o.id)}
                      className="text-[var(--sk-muted)] hover:text-red-600 p-1 shrink-0 cursor-pointer"
                      aria-label="Supprimer cette observation"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[var(--sk-muted)]">
                Notez ici tout symptôme ou changement ponctuel (transit, peau, comportement) pour ne rien oublier chez le vétérinaire.
              </p>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Daily Feeding & Portions */}
          <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Utensils className="w-4 h-4 text-[#6B5494]" />
              <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                Alimentation quotidienne, portions & eau
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                  Nourriture principale / marque
                </label>
                <input
                  type="text"
                  value={pet.feeding.brand}
                  onChange={(e) =>
                    patchPet({ feeding: { ...pet.feeding, brand: e.target.value } })
                  }
                  placeholder="Ex. Foin de Crau + granulés, croquettes sans céréales..."
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                  Quantités / portions
                </label>
                <input
                  type="text"
                  value={pet.feeding.portions}
                  onChange={(e) =>
                    patchPet({ feeding: { ...pet.feeding, portions: e.target.value } })
                  }
                  placeholder="Ex. 50 g matin et soir, verdure 120 g..."
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                  Horaires & rythme des repas
                </label>
                <input
                  type="text"
                  value={pet.feeding.schedule}
                  onChange={(e) =>
                    patchPet({ feeding: { ...pet.feeding, schedule: e.target.value } })
                  }
                  placeholder="Ex. 8 h et 19 h"
                  className={inputClass}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--sk-muted)] mb-1">
                  Eau & hydratation
                </label>
                <input
                  type="text"
                  value={pet.feeding.waterNotes}
                  onChange={(e) =>
                    patchPet({ feeding: { ...pet.feeding, waterNotes: e.target.value } })
                  }
                  placeholder="Ex. Eau filtrée dans une gamelle lourde, fontaine..."
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* 4-Category Food Memo */}
          <section className="space-y-3">
            <div>
              <h3 className="text-sm font-semibold text-[var(--sk-ink)]">
                Mémo des aliments (4 catégories)
              </h3>
              <p className="text-xs text-[var(--sk-muted)]">
                Un repère rapide pour vous, vos proches ou la personne qui garde {pet.name}.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {FOOD_ORDER.map((cat) => {
                const meta = FOOD_MEMO_META[cat];
                const items = pet.foodMemo[cat];
                const isForbidden = cat === 'forbidden';
                return (
                  <div
                    key={cat}
                    className={`rounded-xl border p-4 space-y-3 ${
                      isForbidden
                        ? 'border-red-500/35 bg-red-500/[0.03]'
                        : 'border-[var(--sk-border)] bg-[var(--sk-surface)]'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className={`text-sm font-semibold ${meta.accentClass}`}>
                          {meta.label}
                        </h4>
                        <span className="text-xs text-[var(--sk-muted)] tabular-nums">
                          {items.length}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--sk-muted)] mt-0.5">{meta.hint}</p>
                    </div>

                    <div className="flex flex-wrap gap-1.5 min-h-[32px]">
                      {items.length > 0 ? (
                        items.map((item, idx) => (
                          <span
                            key={`${item}-${idx}`}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border ${
                              isForbidden
                                ? 'border-red-500/30 bg-red-500/10 text-red-800 dark:text-red-300'
                                : 'border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-ink)]'
                            }`}
                          >
                            {item}
                            <button
                              type="button"
                              onClick={() => removeFoodItem(cat, idx)}
                              className="opacity-65 hover:opacity-100 cursor-pointer"
                              aria-label={`Retirer ${item}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-[var(--sk-muted)] italic">
                          Aucun aliment listé.
                        </span>
                      )}
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        addFoodItem(cat);
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={foodInputs[cat]}
                        onChange={(e) =>
                          setFoodInputs((prev) => ({ ...prev, [cat]: e.target.value }))
                        }
                        placeholder="Ajouter un aliment..."
                        className={inputClass}
                      />
                      <button
                        type="submit"
                        className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] hover:border-[#6B5494] cursor-pointer"
                      >
                        <Plus className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="flex items-center gap-2 text-xs text-[var(--sk-muted)]">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span>
              Les consignes importantes et la liste « Interdit / Allergie / Toxique » sont reprises automatiquement dans la Fiche de garde.
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
