import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Eye,
  EyeOff,
  FileDown,
  Plus,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { AppShell } from '../../components/AppShell';
import { useSuite } from '../../components/SuiteContext';
import { consumeInboxItem } from '../../core/bus';
import { getAppById } from '../../core/registry';
import { AppointmentsView } from './AppointmentsView';
import { DossierView } from './DossierView';
import { EmergencyIceView } from './EmergencyIceView';
import { JournalView } from './JournalView';
import {
  createEmptyProfile,
  loadRacineStore,
  saveRacineStore,
  todayIso,
} from './storage';
import { TreatmentsView } from './TreatmentsView';
import { TrendsView } from './TrendsView';
import {
  PROFILE_COLORS,
  type RacineModules,
  type RacineProfile,
  type RacineSectionId,
  type RacineStore,
  type VaultDocument,
} from './types';

const MODULE_LABELS: Array<{ key: keyof RacineModules; label: string; hint: string }> = [
  { key: 'bloodPressure', label: 'Tension artérielle', hint: 'Systolique, diastolique et pouls' },
  { key: 'weight', label: 'Suivi du poids', hint: 'Courbe et évolution dans le temps' },
  { key: 'temperature', label: 'Température', hint: 'Suivi en cas de fièvre' },
  { key: 'glycemia', label: 'Glycémie', hint: 'Mesures glycémiques' },
  { key: 'cycle', label: 'Cycle menstruel', hint: '100 % local, relié aux symptômes' },
  { key: 'labResults', label: 'Bilans & prises de sang', hint: 'Marqueurs biologiques & normes' },
  { key: 'vaccines', label: 'Vaccins & prévention', hint: 'Carnet vaccinal et rappels annuels' },
];

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Lecture impossible'));
    reader.readAsDataURL(blob);
  });
}

export default function RacineApp() {
  const app = getAppById('racine');
  const {
    activeSectionId,
    setActiveSectionId,
    getInboxForApp,
    recordRecent,
    notify,
  } = useSuite();

  const [store, setStore] = useState<RacineStore | null>(null);
  const [discreet, setDiscreet] = useState(false);
  const [modulesModalOpen, setModulesModalOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [newProfileName, setNewProfileName] = useState('');
  const [newProfileRelation, setNewProfileRelation] = useState('Enfant');
  const [newProfileColorIdx, setNewProfileColorIdx] = useState(1);

  // Load IndexedDB store
  useEffect(() => {
    let active = true;
    void loadRacineStore().then((loaded) => {
      if (active) setStore(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  const persistStore = useCallback((next: RacineStore) => {
    setStore(next);
    void saveRacineStore(next);
  }, []);

  const activeProfile: RacineProfile | null = useMemo(() => {
    if (!store) return null;
    return store.profiles.find((p) => p.id === store.activeProfileId) ?? store.profiles[0] ?? null;
  }, [store]);

  const updateActiveProfile = useCallback(
    (updater: (prev: RacineProfile) => RacineProfile) => {
      setStore((prev) => {
        if (!prev) return prev;
        const targetId = prev.activeProfileId;
        const nextProfiles = prev.profiles.map((p) =>
          p.id === targetId
            ? { ...updater(p), updatedAt: new Date().toISOString() }
            : p,
        );
        const next = { ...prev, profiles: nextProfiles };
        void saveRacineStore(next);
        return next;
      });
    },
    [],
  );

  // Record recent activity for launcher
  useEffect(() => {
    if (!activeProfile) return;
    void recordRecent({
      id: `racine-${activeProfile.id}`,
      appId: 'racine',
      title: `Racine · ${activeProfile.name}`,
      subtitle: `${activeProfile.entries.length} saisie(s) · ${activeProfile.treatments.filter((t) => t.active).length} traitement(s)`,
    });
  }, [activeProfile?.id, activeProfile?.name, activeProfile?.entries.length, recordRecent]);

  // Ingest files sent via Skouar Inbox Bus straight into the local Dossier vault
  const inboxItems = getInboxForApp('racine');
  useEffect(() => {
    if (!store || inboxItems.length === 0) return;
    let cancelled = false;
    void (async () => {
      const importedDocs: VaultDocument[] = [];
      for (const item of inboxItems) {
        const popped = consumeInboxItem('racine', item.id);
        if (!popped) continue;
        try {
          const dataUrl = await blobToDataUrl(popped.blob);
          importedDocs.push({
            id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title: popped.name.replace(/\.[^.]+$/, ''),
            category: popped.mimeType.includes('pdf') ? 'report' : 'other',
            date: todayIso(),
            tags: ['import-skouar'],
            fileName: popped.name,
            mimeType: popped.mimeType || 'application/octet-stream',
            size: popped.size,
            dataUrl,
            createdAt: new Date().toISOString(),
          });
        } catch {
          // ignore unreadable item
        }
      }
      if (!cancelled && importedDocs.length > 0) {
        updateActiveProfile((prev) => ({
          ...prev,
          documents: [...importedDocs, ...prev.documents],
        }));
        setActiveSectionId('dossier');
        notify(
          `${importedDocs.length} document(s) ajouté(s) automatiquement dans votre coffre Racine.`,
          'success',
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [inboxItems, store, updateActiveProfile, setActiveSectionId, notify]);

  const currentSection: RacineSectionId = (
    ['journal', 'treatments', 'trends', 'dossier', 'appointments', 'emergency'].includes(
      activeSectionId ?? '',
    )
      ? activeSectionId
      : 'journal'
  ) as RacineSectionId;

  const navigate = useCallback(
    (section: RacineSectionId) => {
      setActiveSectionId(section);
    },
    [setActiveSectionId],
  );

  const handleAddProfile = () => {
    if (!store) return;
    const clean = newProfileName.trim();
    if (!clean) {
      notify('Indique un prénom ou nom de profil.', 'error');
      return;
    }
    const created = createEmptyProfile(clean, newProfileRelation.trim() || 'Famille', newProfileColorIdx);
    const next: RacineStore = {
      profiles: [...store.profiles, created],
      activeProfileId: created.id,
    };
    persistStore(next);
    setNewProfileName('');
    setProfileModalOpen(false);
    notify(`Profil « ${clean} » créé et activé.`, 'success');
  };

  const handleDeleteProfile = (id: string) => {
    if (!store || store.profiles.length <= 1) return;
    const remaining = store.profiles.filter((p) => p.id !== id);
    persistStore({
      profiles: remaining,
      activeProfileId:
        store.activeProfileId === id ? remaining[0].id : store.activeProfileId,
    });
    notify('Profil supprimé.', 'info');
  };

  const toggleModule = (key: keyof RacineModules) => {
    updateActiveProfile((prev) => ({
      ...prev,
      modules: { ...prev.modules, [key]: !prev.modules[key] },
    }));
  };

  if (!store || !activeProfile) {
    return (
      <AppShell app={app}>
        <div className="py-16 text-center text-xs text-[var(--sk-muted)]">
          Ouverture de votre carnet Racine…
        </div>
      </AppShell>
    );
  }

  return (
    <AppShell
      app={app}
      contextTitle={activeProfile.name}
      headerActions={
        <div className="flex items-center gap-2">
          {/* Mode discret (1-click blur, NO PIN lock) */}
          <button
            type="button"
            onClick={() => setDiscreet((v) => !v)}
            aria-pressed={discreet}
            title="Flouter les données de santé à l’écran en un clic"
            className={`inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
              discreet
                ? 'bg-[var(--sk-accent)] text-white border-[var(--sk-accent)]'
                : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
            }`}
          >
            {discreet ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{discreet ? 'Afficher' : 'Mode discret'}</span>
          </button>

          {/* Modules customizer */}
          <button
            type="button"
            onClick={() => setModulesModalOpen(true)}
            title="Activer ou masquer des modules (Cycle, Tension, Glycémie…)"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Modules</span>
          </button>

          {/* Primary CTA: Préparer un RDV (Style 2 header CTA) */}
          <button
            type="button"
            onClick={() => navigate('appointments')}
            className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>Préparer un RDV</span>
          </button>
        </div>
      }
      statusLine={
        <>
          <span>
            Profil actif : {activeProfile.name} ({activeProfile.relation}) · Données 100 % locales
          </span>
          <span>
            {discreet ? 'Mode discret activé' : `${activeProfile.entries.length} jour(s) suivis`}
          </span>
        </>
      }
    >
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Top Profile Switcher Strip (clean, unboxed, Style 2 precision) */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--sk-border)]">
          <div className="flex flex-wrap items-center gap-2">
            {store.profiles.map((prof) => {
              const active = prof.id === activeProfile.id;
              return (
                <button
                  key={prof.id}
                  type="button"
                  onClick={() => persistStore({ ...store, activeProfileId: prof.id })}
                  className={`inline-flex items-center gap-2 h-8 px-3 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--sk-surface)] border-[var(--sk-accent)] text-[var(--sk-ink)]'
                      : 'border-[var(--sk-border)] bg-transparent text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface)]'
                  }`}
                >
                  <span
                    className="w-4 h-4 rounded-full text-[10px] font-semibold text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: prof.color }}
                  >
                    {prof.name.charAt(0).toUpperCase()}
                  </span>
                  <span>{prof.name}</span>
                  <span className="text-[11px] text-[var(--sk-muted)] font-normal">
                    · {prof.relation}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium rounded-lg border border-dashed border-[var(--sk-border-strong)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:border-[var(--sk-accent)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Profil famille</span>
            </button>
          </div>

          {discreet && (
            <button
              type="button"
              onClick={() => setDiscreet(false)}
              className="text-xs font-medium text-[var(--sk-accent)] hover:underline cursor-pointer"
            >
              Mode discret actif — cliquer pour réafficher
            </button>
          )}
        </div>

        {/* Active Section */}
        {currentSection === 'journal' && (
          <JournalView
            profile={activeProfile}
            discreet={discreet}
            onUpdateProfile={updateActiveProfile}
            onNavigate={navigate}
          />
        )}

        {currentSection === 'treatments' && (
          <TreatmentsView
            profile={activeProfile}
            discreet={discreet}
            onUpdateProfile={updateActiveProfile}
            onNotify={notify}
          />
        )}

        {currentSection === 'trends' && (
          <TrendsView
            profile={activeProfile}
            discreet={discreet}
            onUpdateProfile={updateActiveProfile}
            onNotify={notify}
          />
        )}

        {currentSection === 'dossier' && (
          <DossierView
            profile={activeProfile}
            discreet={discreet}
            onUpdateProfile={updateActiveProfile}
            onNotify={notify}
          />
        )}

        {currentSection === 'appointments' && (
          <AppointmentsView
            profile={activeProfile}
            discreet={discreet}
            onUpdateProfile={updateActiveProfile}
            onNotify={notify}
          />
        )}

        {currentSection === 'emergency' && (
          <EmergencyIceView
            profile={activeProfile}
            discreet={discreet}
            onUpdateProfile={updateActiveProfile}
            onNotify={notify}
          />
        )}
      </div>

      {/* Modal: Modules à la carte */}
      {modulesModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Personnaliser les modules de Racine"
          onClick={() => setModulesModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[var(--sk-border)] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Modules à la carte · {activeProfile.name}</h3>
                <p className="text-xs text-[var(--sk-muted)]">
                  Masque les rubriques inutiles pour garder une interface légère.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModulesModalOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 divide-y divide-[var(--sk-border)]">
              {MODULE_LABELS.map((mod) => {
                const enabled = activeProfile.modules[mod.key];
                return (
                  <label
                    key={mod.key}
                    className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <div>
                      <p className="text-sm font-medium text-[var(--sk-ink)]">{mod.label}</p>
                      <p className="text-xs text-[var(--sk-muted)]">{mod.hint}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleModule(mod.key)}
                      className="w-4 h-4 accent-[var(--sk-accent)] cursor-pointer shrink-0"
                    />
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Multi-profils famille */}
      {profileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Gérer les profils famille"
          onClick={() => setProfileModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-[var(--sk-border)] flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold">Profils famille</h3>
                <p className="text-xs text-[var(--sk-muted)]">
                  Suis ton dossier ou ajoute un enfant / parent aidé séparément.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Fermer"
                className="w-8 h-8 rounded-lg border border-[var(--sk-border)] flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-5">
              {/* Existing profiles */}
              <div className="divide-y divide-[var(--sk-border)] border border-[var(--sk-border)] rounded-xl">
                {store.profiles.map((p) => (
                  <div key={p.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-6 h-6 rounded-full text-white font-semibold flex items-center justify-center shrink-0"
                        style={{ backgroundColor: p.color }}
                      >
                        {p.name.charAt(0).toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[var(--sk-ink)] truncate">{p.name}</p>
                        <p className="text-[var(--sk-muted)]">{p.relation}</p>
                      </div>
                    </div>
                    {store.profiles.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteProfile(p.id)}
                        aria-label={`Supprimer le profil ${p.name}`}
                        className="p-1.5 text-[var(--sk-muted)] hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Add profile form */}
              <div className="space-y-3 pt-2 border-t border-[var(--sk-border)]">
                <p className="text-xs font-semibold text-[var(--sk-ink)]">Ajouter un profil</p>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={newProfileName}
                    onChange={(e) => setNewProfileName(e.target.value)}
                    placeholder="Prénom"
                    className="h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                  <input
                    type="text"
                    value={newProfileRelation}
                    onChange={(e) => setNewProfileRelation(e.target.value)}
                    placeholder="Lien (Enfant, Parent…)"
                    className="h-9 px-3 text-xs rounded-lg border border-[var(--sk-border)] bg-[var(--sk-bg)]"
                  />
                </div>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    {PROFILE_COLORS.map((c, idx) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewProfileColorIdx(idx)}
                        aria-label={`Couleur ${idx + 1}`}
                        className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                          newProfileColorIdx === idx ? 'ring-2 ring-offset-2 ring-[var(--sk-accent)] scale-105' : ''
                        }`}
                        style={{ backgroundColor: c }}
                      />
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={handleAddProfile}
                    className="inline-flex items-center gap-1 px-3.5 h-8 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-white hover:bg-[var(--sk-accent-hover)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Créer</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
