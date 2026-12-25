import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  FileHeart,
  PawPrint,
  Pencil,
  Phone,
  Plus,
  Scale,
  ShieldAlert,
  Stethoscope,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { getAppById } from '../../core/registry';
import { CareAndFoodView } from './CareAndFoodView';
import { EmergencyAndVetView } from './EmergencyAndVetView';
import { PetProfileModal } from './PetProfileModal';
import { SittingSheetView } from './SittingSheetView';
import {
  createDefaultEmergencyKit,
  deletePetProfile,
  formatPetAge,
  formatPetWeight,
  loadSuricateWorkspace,
  saveEmergencyKit,
  savePetProfile,
} from './storage';
import {
  CARE_EVENT_LABELS,
  getSpeciesLabel,
  type EmergencyKitConfig,
  type PetProfile,
  type SuricateSectionId,
} from './types';

interface UpcomingReminder {
  petId: string;
  petName: string;
  title: string;
  typeLabel: string;
  dueDate: string;
  diffDays: number;
}

export default function SuricateApp() {
  const app = getAppById('suricate');
  const { activeSectionId, setActiveSectionId, openApp, recordRecent, notify } = useSuite();

  const [loading, setLoading] = useState(true);
  const [pets, setPets] = useState<PetProfile[]>([]);
  const [activePetId, setActivePetId] = useState<string>('');
  const [emergencyKit, setEmergencyKit] = useState<EmergencyKitConfig>(() =>
    createDefaultEmergencyKit([]),
  );

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingPet, setEditingPet] = useState<PetProfile | null>(null);
  const [copiedIcadId, setCopiedIcadId] = useState<string | null>(null);

  const section: SuricateSectionId = (
    activeSectionId && ['pets', 'care', 'sitting', 'emergency'].includes(activeSectionId)
      ? activeSectionId
      : 'pets'
  ) as SuricateSectionId;

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const data = await loadSuricateWorkspace();
        if (!alive) return;
        setPets(data.pets);
        setEmergencyKit(data.emergencyKit);
        if (data.pets.length > 0) {
          setActivePetId(data.pets[0].id);
        }
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const activePet = useMemo(
    () => pets.find((p) => p.id === activePetId) ?? pets[0] ?? null,
    [pets, activePetId],
  );

  const upcomingReminders = useMemo<UpcomingReminder[]>(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const items: UpcomingReminder[] = [];

    for (const pet of pets) {
      for (const ev of pet.careEvents) {
        if (!ev.nextDueDate) continue;
        const due = new Date(`${ev.nextDueDate}T00:00:00`);
        if (Number.isNaN(due.getTime())) continue;
        const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        if (diffDays <= 60) {
          items.push({
            petId: pet.id,
            petName: pet.name,
            title: ev.title,
            typeLabel: CARE_EVENT_LABELS[ev.type],
            dueDate: ev.nextDueDate,
            diffDays,
          });
        }
      }
    }

    return items.sort((a, b) => a.diffDays - b.diffDays);
  }, [pets]);

  const handleSavePet = useCallback(
    async (saved: PetProfile) => {
      await savePetProfile(saved);
      setPets((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [...prev, saved];
      });
      setActivePetId(saved.id);
      setModalOpen(false);
      setEditingPet(null);
      notify(`Profil de ${saved.name} enregistré.`);
      void recordRecent({
        id: saved.id,
        appId: 'suricate',
        title: saved.name,
        subtitle: getSpeciesLabel(saved.species),
        meta: { age: formatPetAge(saved.birthDate) },
      });
    },
    [notify, recordRecent],
  );

  const pendingPetSavesRef = useRef<Map<string, { timer: number; pet: PetProfile }>>(new Map());
  const pendingKitSaveRef = useRef<{ timer: number; config: EmergencyKitConfig } | null>(null);

  useEffect(() => {
    const petTimers = pendingPetSavesRef.current;
    return () => {
      petTimers.forEach((entry) => {
        window.clearTimeout(entry.timer);
        void savePetProfile(entry.pet);
      });
      petTimers.clear();
      if (pendingKitSaveRef.current) {
        window.clearTimeout(pendingKitSaveRef.current.timer);
        void saveEmergencyKit(pendingKitSaveRef.current.config);
        pendingKitSaveRef.current = null;
      }
    };
  }, []);

  const handleUpdatePet = useCallback((next: PetProfile) => {
    setPets((prev) => prev.map((p) => (p.id === next.id ? next : p)));
    const existing = pendingPetSavesRef.current.get(next.id);
    if (existing) window.clearTimeout(existing.timer);
    const timer = window.setTimeout(() => {
      pendingPetSavesRef.current.delete(next.id);
      void savePetProfile(next);
    }, 350);
    pendingPetSavesRef.current.set(next.id, { timer, pet: next });
  }, []);

  const handleDeletePet = useCallback(
    async (petId: string) => {
      const pending = pendingPetSavesRef.current.get(petId);
      if (pending) {
        window.clearTimeout(pending.timer);
        pendingPetSavesRef.current.delete(petId);
      }
      const target = pets.find((p) => p.id === petId);
      await deletePetProfile(petId);
      const remaining = pets.filter((p) => p.id !== petId);
      setPets(remaining);
      setActivePetId(remaining[0]?.id ?? '');
      setModalOpen(false);
      setEditingPet(null);
      if (target) notify(`Profil de ${target.name} supprimé.`);
    },
    [pets, notify],
  );

  const handleUpdateEmergencyKit = useCallback((next: EmergencyKitConfig) => {
    setEmergencyKit(next);
    if (pendingKitSaveRef.current) {
      window.clearTimeout(pendingKitSaveRef.current.timer);
    }
    const timer = window.setTimeout(() => {
      pendingKitSaveRef.current = null;
      void saveEmergencyKit(next);
    }, 350);
    pendingKitSaveRef.current = { timer, config: next };
  }, []);

  const handleOpenExternalApp = useCallback(
    (target: 'marge' | 'plume') => {
      openApp(target);
    },
    [openApp],
  );

  const copyIcad = async (pet: PetProfile) => {
    if (!pet.icadNumber) return;
    await navigator.clipboard.writeText(pet.icadNumber);
    setCopiedIcadId(pet.id);
    notify(`Numéro I-CAD de ${pet.name} copié.`);
    window.setTimeout(() => setCopiedIcadId(null), 1600);
  };

  const openCreateModal = () => {
    setEditingPet(null);
    setModalOpen(true);
  };

  const openEditModal = (pet: PetProfile) => {
    setEditingPet(pet);
    setModalOpen(true);
  };

  const getLatestWeightText = (pet: PetProfile) => {
    if (pet.weights.length === 0) return null;
    const latest = [...pet.weights].sort((a, b) => b.date.localeCompare(a.date))[0];
    return formatPetWeight(latest.value, pet.weightUnit);
  };

  return (
    <AppShell
      app={app}
      contextTitle={activePet ? activePet.name : 'Mes animaux'}
      onNewAction={openCreateModal}
      newLabel="Ajouter un animal"
      headerActions={
        activePet && section !== 'pets' ? (
          <button
            type="button"
            onClick={() => openEditModal(activePet)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            Modifier le profil
          </button>
        ) : undefined
      }
      statusLine={
        <span>
          {pets.length} {pets.length > 1 ? 'animaux enregistrés' : 'animal enregistré'} · 100 % hors ligne
        </span>
      }
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {/* Multi-pet switcher bar */}
        {!loading && pets.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pb-1">
            {pets.map((p) => {
              const selected = activePet?.id === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setActivePetId(p.id)}
                  className={`inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#6B5494] bg-[#6B5494]/10 text-[var(--sk-ink)]'
                      : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                  }`}
                >
                  {p.photoDataUrl ? (
                    <img
                      src={p.photoDataUrl}
                      alt={p.name}
                      className="w-6 h-6 rounded-md object-cover"
                    />
                  ) : (
                    <span className="w-6 h-6 rounded-md bg-[#6B5494]/15 text-[#6B5494] flex items-center justify-center">
                      <PawPrint className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <span>{p.name}</span>
                  <span className="text-[11px] text-[var(--sk-muted)]">
                    {getSpeciesLabel(p.species)}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-dashed border-[var(--sk-border)] text-xs font-medium text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:border-[#6B5494] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Ajouter un animal
            </button>
          </div>
        )}

        {loading ? (
          <div className="py-16 text-center text-sm text-[var(--sk-muted)]">
            Chargement de vos animaux…
          </div>
        ) : section === 'pets' ? (
          /* =============================================================== */
          /* SECTION 1: MES ANIMAUX (DASHBOARD & PROFILES)                   */
          /* =============================================================== */
          <div className="space-y-6">
            {/* Upcoming Care Reminders across all pets */}
            {upcomingReminders.length > 0 && (
              <section className="rounded-xl border border-amber-500/30 bg-amber-500/[0.04] p-4 sm:p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <CalendarClock className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <h2 className="text-sm font-semibold text-[var(--sk-ink)]">
                    Prochains rappels de soins ({upcomingReminders.length})
                  </h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {upcomingReminders.slice(0, 6).map((rem, idx) => (
                    <button
                      key={`${rem.petId}-${rem.dueDate}-${idx}`}
                      type="button"
                      onClick={() => {
                        setActivePetId(rem.petId);
                        setActiveSectionId('care');
                      }}
                      className="text-left p-3 rounded-lg bg-[var(--sk-surface)] border border-[var(--sk-border)] hover:border-[#6B5494] transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--sk-ink)] truncate">
                          {rem.petName} · {rem.typeLabel}
                        </span>
                        <span
                          className={`text-[11px] font-semibold shrink-0 ${
                            rem.diffDays < 0
                              ? 'text-red-600'
                              : rem.diffDays <= 14
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-[var(--sk-muted)]'
                          }`}
                        >
                          {rem.diffDays < 0
                            ? `Retard ${Math.abs(rem.diffDays)} j`
                            : rem.diffDays === 0
                              ? 'Aujourd’hui'
                              : `Dans ${rem.diffDays} j`}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--sk-muted)] truncate mt-0.5">
                        {rem.title} ({new Date(`${rem.dueDate}T12:00:00`).toLocaleDateString('fr-FR')})
                      </p>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {pets.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[var(--sk-border)] bg-[var(--sk-surface)] p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-xl bg-[#6B5494]/12 text-[#6B5494] flex items-center justify-center mx-auto">
                  <PawPrint className="w-6 h-6" />
                </div>
                <h2 className="text-base font-semibold text-[var(--sk-ink)]">
                  Aucun animal enregistré
                </h2>
                <p className="text-sm text-[var(--sk-muted)] max-w-md mx-auto">
                  Créez la fiche de votre compagnon pour suivre sa santé, préparer une fiche de garde ou générer votre kit d’urgence logement & portefeuille.
                </p>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg bg-[#6B5494] text-white hover:opacity-95 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter mon premier animal
                </button>
              </div>
            ) : (
              <>
                {/* Cards Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {pets.map((p) => {
                    const isSelected = activePet?.id === p.id;
                    const lastWt = getLatestWeightText(p);
                    return (
                      <article
                        key={p.id}
                        onClick={() => setActivePetId(p.id)}
                        className={`rounded-xl border p-5 transition-colors cursor-pointer space-y-4 ${
                          isSelected
                            ? 'border-[#6B5494] bg-[var(--sk-surface)] shadow-sm'
                            : 'border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-muted)]'
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          {p.photoDataUrl ? (
                            <img
                              src={p.photoDataUrl}
                              alt={p.name}
                              className="w-16 h-16 rounded-xl object-cover border border-[var(--sk-border)] shrink-0"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-xl bg-[#6B5494]/12 text-[#6B5494] flex items-center justify-center shrink-0">
                              <PawPrint className="w-7 h-7" />
                            </div>
                          )}

                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <h3 className="text-base font-semibold text-[var(--sk-ink)] truncate">
                                  {p.name}
                                </h3>
                                <p className="text-xs text-[var(--sk-muted)]">
                                  {getSpeciesLabel(p.species)}
                                  {p.breed ? ` · ${p.breed}` : ''}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openEditModal(p);
                                }}
                                className="p-1.5 rounded-lg text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                                aria-label={`Modifier ${p.name}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-xs text-[var(--sk-muted)]">
                              <span>{formatPetAge(p.birthDate)}</span>
                              {lastWt && (
                                <span className="inline-flex items-center gap-1 text-[var(--sk-ink)] font-medium">
                                  <Scale className="w-3 h-3 text-[#6B5494]" />
                                  {lastWt}
                                </span>
                              )}
                              {p.icadNumber && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    void copyIcad(p);
                                  }}
                                  className="inline-flex items-center gap-1 font-mono text-[11px] px-1.5 py-0.5 rounded bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] hover:bg-[#6B5494]/15 cursor-pointer"
                                  title="Copier le numéro I-CAD"
                                >
                                  {copiedIcadId === p.id ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  I-CAD {p.icadNumber}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>

                        {p.guidelines.length > 0 && (
                          <div className="rounded-lg bg-amber-500/[0.06] border border-amber-500/25 px-3 py-2 text-xs text-[var(--sk-ink)] space-y-1">
                            <div className="flex items-center gap-1.5 font-semibold text-amber-800 dark:text-amber-300">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Réflexes importants ({p.guidelines.length})
                            </div>
                            <p className="text-[var(--sk-muted)] line-clamp-2">
                              {p.guidelines[0]}
                            </p>
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--sk-border)]">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActivePetId(p.id);
                              setActiveSectionId('care');
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:border-[#6B5494] cursor-pointer"
                          >
                            <Stethoscope className="w-3.5 h-3.5 text-[#6B5494]" />
                            Santé & Repas
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActivePetId(p.id);
                              setActiveSectionId('sitting');
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:border-[#6B5494] cursor-pointer"
                          >
                            <FileHeart className="w-3.5 h-3.5 text-[#6B5494]" />
                            Fiche de garde
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActivePetId(p.id);
                              setActiveSectionId('emergency');
                            }}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] text-[var(--sk-ink)] hover:border-red-600 cursor-pointer"
                          >
                            <ShieldAlert className="w-3.5 h-3.5 text-red-600" />
                            Urgence & Secours
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>

                {/* Active Pet Detailed Summary */}
                {activePet && (
                  <section className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 grid grid-cols-1 md:grid-cols-3 gap-5">
                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B5494]">
                        Profil · {activePet.name}
                      </h3>
                      <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
                        {activePet.distinctiveMarks || 'Aucun signe distinctif renseigné.'}
                      </p>
                      {activePet.temperament && (
                        <p className="text-xs text-[var(--sk-ink)] leading-relaxed">
                          <span className="font-medium">Caractère : </span>
                          {activePet.temperament}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B5494]">
                        Vétérinaire & urgence
                      </h3>
                      <p className="text-xs text-[var(--sk-ink)] font-medium">
                        {activePet.vetName || 'Clinique non renseignée'}
                      </p>
                      {activePet.vetPhone && (
                        <p className="text-xs text-[var(--sk-muted)] flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5" />
                          {activePet.vetPhone}
                        </p>
                      )}
                      {activePet.emergencyVetPhone && (
                        <p className="text-xs text-red-700 dark:text-red-400 font-medium">
                          Urgences 24/7 : {activePet.emergencyVetPhone}
                        </p>
                      )}
                      {activePet.insurance && (
                        <p className="text-xs text-[var(--sk-muted)]">
                          Mutuelle : {activePet.insurance}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-[#6B5494]">
                        Aliments interdits
                      </h3>
                      {activePet.foodMemo.forbidden.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {activePet.foodMemo.forbidden.map((f, i) => (
                            <span
                              key={i}
                              className="px-2 py-0.5 text-xs rounded border border-red-500/30 bg-red-500/10 text-red-700 dark:text-red-300"
                            >
                              {f}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-[var(--sk-muted)]">
                          Aucun aliment interdit enregistré dans le mémo.
                        </p>
                      )}
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        ) : section === 'care' ? (
          activePet ? (
            <CareAndFoodView pet={activePet} onUpdatePet={handleUpdatePet} />
          ) : (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-8 text-center text-sm text-[var(--sk-muted)]">
              Ajoutez un premier animal pour suivre ses soins, pesées et repas.
            </div>
          )
        ) : section === 'sitting' ? (
          activePet ? (
            <SittingSheetView
              pet={activePet}
              onUpdatePet={handleUpdatePet}
              onNotify={notify}
              onOpenExternalApp={handleOpenExternalApp}
            />
          ) : (
            <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] p-8 text-center text-sm text-[var(--sk-muted)]">
              Ajoutez un premier animal pour créer sa fiche de garde et sa checklist valise.
            </div>
          )
        ) : (
          <EmergencyAndVetView
            pets={pets}
            activePet={activePet}
            emergencyKit={emergencyKit}
            onUpdateEmergencyKit={handleUpdateEmergencyKit}
            onNotify={notify}
            onOpenExternalApp={handleOpenExternalApp}
          />
        )}
      </div>

      <PetProfileModal
        open={modalOpen}
        pet={editingPet}
        onClose={() => {
          setModalOpen(false);
          setEditingPet(null);
        }}
        onSave={(saved) => void handleSavePet(saved)}
        onDelete={(id) => void handleDeletePet(id)}
      />
    </AppShell>
  );
}
