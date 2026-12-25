import { useMemo, useState } from 'react';
import { Archive, Info, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { diffDaysIso, formatShortFrDate, todayIso } from './storage';
import {
  INTAKE_SLOT_LABELS,
  type IntakeSlot,
  type RacineProfile,
  type TreatmentItem,
} from './types';

interface TreatmentsViewProps {
  profile: RacineProfile;
  discreet: boolean;
  onUpdateProfile: (updater: (prev: RacineProfile) => RacineProfile) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

const ALL_SLOTS: IntakeSlot[] = ['morning', 'noon', 'evening', 'night', 'as_needed'];

export function TreatmentsView({
  profile,
  discreet,
  onUpdateProfile,
  onNotify,
}: TreatmentsViewProps) {
  const [showArchived, setShowArchived] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [slots, setSlots] = useState<IntakeSlot[]>(['morning']);
  const [frequency, setFrequency] = useState('Tous les jours');
  const [startDate, setStartDate] = useState(todayIso());
  const [renewalDate, setRenewalDate] = useState('');
  const [prescriber, setPrescriber] = useState('');
  const [sideEffects, setSideEffects] = useState('');
  const [notes, setNotes] = useState('');
  const [vital, setVital] = useState(false);

  const blurClass = discreet ? 'blur-md select-none transition-[filter] duration-150' : '';
  const today = todayIso();

  const activeTreatments = useMemo(
    () => profile.treatments.filter((t) => t.active),
    [profile.treatments],
  );
  const archivedTreatments = useMemo(
    () => profile.treatments.filter((t) => !t.active),
    [profile.treatments],
  );

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDosage('');
    setSlots(['morning']);
    setFrequency('Tous les jours');
    setStartDate(todayIso());
    setRenewalDate('');
    setPrescriber('');
    setSideEffects('');
    setNotes('');
    setVital(false);
  };

  const openEdit = (t: TreatmentItem) => {
    setEditingId(t.id);
    setName(t.name);
    setDosage(t.dosage);
    setSlots(t.slots.length > 0 ? t.slots : ['morning']);
    setFrequency(t.frequency);
    setStartDate(t.startDate);
    setRenewalDate(t.renewalDate ?? '');
    setPrescriber(t.prescriber ?? '');
    setSideEffects(t.sideEffects ?? '');
    setNotes(t.notes ?? '');
    setVital(Boolean(t.vital));
    setFormOpen(true);
  };

  const toggleSlotChoice = (slot: IntakeSlot) => {
    setSlots((prev) =>
      prev.includes(slot) ? (prev.length > 1 ? prev.filter((s) => s !== slot) : prev) : [...prev, slot],
    );
  };

  const handleSaveTreatment = () => {
    const cleanName = name.trim();
    if (!cleanName) {
      onNotify('Indique le nom du traitement ou complément.', 'error');
      return;
    }
    const item: TreatmentItem = {
      id: editingId ?? `trt-${Date.now()}`,
      name: cleanName,
      dosage: dosage.trim() || 'Posologie libre',
      slots,
      frequency: frequency.trim() || 'Tous les jours',
      startDate: startDate || todayIso(),
      renewalDate: renewalDate || undefined,
      prescriber: prescriber.trim() || undefined,
      sideEffects: sideEffects.trim() || undefined,
      notes: notes.trim() || undefined,
      active: true,
      vital,
    };

    onUpdateProfile((prev) => ({
      ...prev,
      treatments: editingId
        ? prev.treatments.map((t) => (t.id === editingId ? { ...item, active: t.active } : t))
        : [item, ...prev.treatments],
    }));

    onNotify(
      editingId ? `« ${cleanName} » mis à jour.` : `« ${cleanName} » ajouté à votre fiche traitements.`,
      'success',
    );
    resetForm();
    setFormOpen(false);
  };

  const toggleActive = (treatmentId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      treatments: prev.treatments.map((t) =>
        t.id === treatmentId ? { ...t, active: !t.active } : t,
      ),
    }));
  };

  const deleteTreatment = (treatmentId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      treatments: prev.treatments.filter((t) => t.id !== treatmentId),
    }));
    onNotify('Traitement retiré du carnet.', 'info');
  };

  const visibleList = showArchived ? archivedTreatments : activeTreatments;

  return (
    <div className="space-y-6">
      {/* Header action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-semibold tracking-tight">
            Traitements &amp; posologies
          </h2>
          <p className="text-xs text-[var(--sk-muted)]">
            Fiche de référence de vos médicaments, dosages, consignes et dates de renouvellement
            (incluse dans la synthèse PDF et la carte ICE).
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (formOpen && editingId) resetForm();
            setFormOpen((v) => !v);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{formOpen ? 'Fermer le formulaire' : 'Ajouter un traitement'}</span>
        </button>
      </div>

      {/* Clear safety reminder: reference memo only, no intake tracking */}
      <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] px-4 py-3 flex items-start gap-2.5 text-xs text-[var(--sk-muted)]">
        <Info className="w-4 h-4 text-[var(--sk-accent)] shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-medium text-[var(--sk-ink)]">Mémo de référence uniquement</strong>{' '}
          : Racine fonctionne 100 % hors ligne sans notification ni pointage des prises quotidiennes,
          afin d’éviter tout risque d’oubli ou de double prise. Pour le suivi réel de vos prises,
          fiez-vous à votre pilulier physique et à votre ordonnance.
        </p>
      </div>

      {/* Add / Edit Treatment Form */}
      {formOpen && (
        <section className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-5 space-y-4">
          <h3 className="text-sm font-semibold">
            {editingId ? 'Modifier le traitement' : 'Nouveau traitement ou complément'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Nom *</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="ex. Levothyrox, Vitamine D3, Magnésium…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Dosage / Posologie</span>
              <input
                type="text"
                value={dosage}
                onChange={(e) => setDosage(e.target.value)}
                placeholder="ex. 50 µg, 1 gélule, 500 mg…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Fréquence</span>
              <input
                type="text"
                value={frequency}
                onChange={(e) => setFrequency(e.target.value)}
                placeholder="Tous les jours, Cure 3 mois, Au besoin…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Date de début</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full h-9 px-3 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Fin / Renouvellement ordonnance</span>
              <input
                type="date"
                value={renewalDate}
                onChange={(e) => setRenewalDate(e.target.value)}
                className="w-full h-9 px-3 font-mono-tabular rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Prescripteur</span>
              <input
                type="text"
                value={prescriber}
                onChange={(e) => setPrescriber(e.target.value)}
                placeholder="Dr…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="sm:col-span-2 lg:col-span-1 space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Effets secondaires observés</span>
              <input
                type="text"
                value={sideEffects}
                onChange={(e) => setSideEffects(e.target.value)}
                placeholder="Aucun, ou précision à signaler au médecin…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
            <label className="sm:col-span-2 space-y-1 text-xs">
              <span className="font-medium text-[var(--sk-ink)]">Consigne / Note</span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="À jeun, pendant un repas, espacer de 2 h…"
                className="w-full h-9 px-3 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--sk-border)]">
            <div className="space-y-1.5">
              <span className="text-xs font-medium text-[var(--sk-ink)] block">
                Moments habituels (à titre indicatif)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ALL_SLOTS.map((slot) => {
                  const active = slots.includes(slot);
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => toggleSlotChoice(slot)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                          : 'border-[var(--sk-border)] bg-[var(--sk-bg)] hover:border-[var(--sk-accent)]'
                      }`}
                    >
                      {INTAKE_SLOT_LABELS[slot]}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={vital}
                onChange={(e) => setVital(e.target.checked)}
                className="accent-[var(--sk-accent)]"
              />
              <span>Signaler comme traitement important sur la carte Urgence ICE</span>
            </label>
          </div>

          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                resetForm();
                setFormOpen(false);
              }}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={handleSaveTreatment}
              className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] cursor-pointer"
            >
              {editingId ? 'Enregistrer' : 'Ajouter à la fiche'}
            </button>
          </div>
        </section>
      )}

      {/* Active / Archived Treatments List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--sk-surface-muted)]">
            <button
              type="button"
              onClick={() => setShowArchived(false)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                !showArchived
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              En cours ({activeTreatments.length})
            </button>
            <button
              type="button"
              onClick={() => setShowArchived(true)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                showArchived
                  ? 'bg-[var(--sk-surface)] text-[var(--sk-ink)] shadow-xs'
                  : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
              }`}
            >
              Terminés / Archivés ({archivedTreatments.length})
            </button>
          </div>
        </div>

        <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${blurClass}`}>
          {visibleList.length === 0 ? (
            <div className="md:col-span-2 rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-6 text-center text-xs text-[var(--sk-muted)]">
              {showArchived
                ? 'Aucun traitement archivé pour le moment.'
                : 'Aucun traitement en cours renseigné.'}
            </div>
          ) : (
            visibleList.map((t) => {
              const renewalDays = t.renewalDate ? diffDaysIso(today, t.renewalDate) : null;
              const renewalSoon = renewalDays !== null && renewalDays <= 14;
              return (
                <article
                  key={t.id}
                  className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h4 className="text-sm font-semibold text-[var(--sk-ink)]">
                        {t.name}{' '}
                        <span className="font-normal text-[var(--sk-muted)]">{t.dosage}</span>
                      </h4>
                      <p className="text-xs text-[var(--sk-muted)] mt-0.5">
                        {t.slots.map((s) => INTAKE_SLOT_LABELS[s]).join(' · ')} · {t.frequency}
                        {t.vital ? ' · Important (ICE)' : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(t)}
                        className="px-2.5 py-1 text-xs font-medium rounded-md border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleActive(t.id)}
                        title={t.active ? 'Archiver' : 'Réactiver'}
                        aria-label={t.active ? 'Archiver' : 'Réactiver'}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        {t.active ? (
                          <Archive className="w-3.5 h-3.5" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteTreatment(t.id)}
                        aria-label={`Supprimer ${t.name}`}
                        className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-red-600 hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {(t.notes || t.prescriber || t.sideEffects) && (
                    <div className="text-xs text-[var(--sk-muted)] space-y-1">
                      {t.notes && <p>{t.notes}</p>}
                      {t.prescriber && <p>Prescripteur : {t.prescriber}</p>}
                      {t.sideEffects && (
                        <p className="text-amber-700 dark:text-amber-400">
                          Effets notés : {t.sideEffects}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="pt-3 border-t border-[var(--sk-border)] flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tabular">
                    <span className="text-[var(--sk-muted)]">
                      Depuis le {formatShortFrDate(t.startDate)}
                    </span>
                    {renewalDays !== null && (
                      <span
                        className={
                          renewalSoon
                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                            : 'text-[var(--sk-muted)]'
                        }
                      >
                        Ordonnance : {formatShortFrDate(t.renewalDate!)} (
                        {renewalDays <= 0 ? 'échue' : `J-${renewalDays}`})
                      </span>
                    )}
                  </div>
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
