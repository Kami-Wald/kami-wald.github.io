import { useEffect, useState } from 'react';
import {
  Activity,
  Archive,
  Check,
  Copy,
  Monitor,
  Moon,
  RotateCcw,
  Sliders,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { formatAnonymizedDiagnosticReport, runLocalDiagnostics } from '../core/diagnostics';
import { resetAllLocalData } from '../core/storage';
import type { AccentPreset, DiagnosticCheck, LogoVariant, ThemeMode } from '../core/types';
import { SkouarLogo } from './SkouarLogo';
import { useSuite, type SettingsTab } from './SuiteContext';

const TABS: Array<{ id: SettingsTab; label: string; icon: typeof Sliders }> = [
  { id: 'general', label: 'Général', icon: Sliders },
  { id: 'backups', label: 'Sauvegardes', icon: Archive },
  { id: 'diagnostics', label: 'Diagnostic', icon: Activity },
];

const LOGO_CHOICES: Array<{ id: LogoVariant; label: string; note: string }> = [
  { id: 'square-s', label: 'Square S', note: 'Carré + S géométrique' },
  { id: 'place-allees', label: 'La Place', note: '4 allées & centre' },
  { id: 'jardin', label: 'Le Jardin', note: 'Mosaïque 3 espaces' },
];

export function SettingsModal() {
  const {
    settingsOpen,
    settingsTab,
    openSettings,
    closeSettings,
    settings,
    updateSettings,
    openBackupModal,
    reloadFromStorage,
    goHome,
    notify,
  } = useSuite();

  const [tab, setTab] = useState<SettingsTab>(settingsTab);
  const [confirmReset, setConfirmReset] = useState(false);
  const [checks, setChecks] = useState<DiagnosticCheck[]>([]);
  const [copiedReport, setCopiedReport] = useState(false);

  useEffect(() => {
    setTab(settingsTab);
  }, [settingsTab, settingsOpen]);

  useEffect(() => {
    if (settingsOpen && tab === 'diagnostics') {
      void runLocalDiagnostics().then(setChecks);
    }
  }, [settingsOpen, tab]);

  useEffect(() => {
    if (!settingsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSettings();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [settingsOpen, closeSettings]);

  if (!settingsOpen) return null;

  const handleResetAll = async () => {
    await resetAllLocalData();
    await reloadFromStorage();
    setConfirmReset(false);
    closeSettings();
    goHome();
    notify('Toutes les données locales Skouar ont été réinitialisées.', 'info');
  };

  const handleCopyReport = async () => {
    const text = formatAnonymizedDiagnosticReport(checks);
    try {
      await navigator.clipboard.writeText(text);
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 2000);
      notify('Rapport anonymisé copié dans le presse-papiers.', 'success');
    } catch {
      notify('Impossible de copier automatiquement le rapport.', 'error');
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Réglages Skouar"
      onClick={closeSettings}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-2xl w-full max-h-[88vh] flex flex-col rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 h-14 border-b border-[var(--sk-border)] flex items-center justify-between">
          <h2 className="text-base font-semibold">Réglages Skouar</h2>
          <button
            type="button"
            onClick={closeSettings}
            aria-label="Fermer les réglages"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Strip */}
        <div className="px-6 border-b border-[var(--sk-border)] flex items-center gap-2 overflow-x-auto">
          {TABS.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  openSettings(item.id);
                }}
                className={`inline-flex items-center gap-2 py-3 px-2 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--sk-accent)] text-[var(--sk-ink)] font-semibold'
                    : 'border-transparent text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {tab === 'general' && (
            <>
              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-[var(--sk-muted)] block">
                  Thème d’affichage
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'system', label: 'Système', icon: Monitor },
                      { id: 'light', label: 'Clair', icon: Sun },
                      { id: 'dark', label: 'Sombre', icon: Moon },
                    ] as Array<{ id: ThemeMode; label: string; icon: typeof Sun }>
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = settings.theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => void updateSettings({ theme: opt.id })}
                        className={`flex items-center justify-center gap-2 h-10 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                            : 'border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:bg-[var(--sk-surface-muted)]'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-[var(--sk-muted)] block">
                  Couleur d’accent (Charte hybride)
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {(
                    [
                      {
                        id: 'sapin',
                        label: 'Vert Sapin',
                        desc: 'Papier Minéral · calme & éditorial',
                        swatch: '#176B5E',
                      },
                      {
                        id: 'vermillon',
                        label: 'Vermillon Atelier',
                        desc: 'Tactile Braun · franc & précis',
                        swatch: '#D94E28',
                      },
                    ] as Array<{ id: AccentPreset; label: string; desc: string; swatch: string }>
                  ).map((preset) => {
                    const active = settings.accent === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => void updateSettings({ accent: preset.id })}
                        className={`flex items-center gap-3 p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                          active
                            ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/50'
                            : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)]/60'
                        }`}
                      >
                        <span
                          className="w-7 h-7 rounded-md shrink-0"
                          style={{ backgroundColor: preset.swatch }}
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold">{preset.label}</p>
                          <p className="text-xs text-[var(--sk-muted)] truncate">{preset.desc}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-[var(--sk-muted)] block">
                  Marque du logo Skouar
                </label>
                <div className="grid grid-cols-3 gap-2.5">
                  {LOGO_CHOICES.map((choice) => {
                    const active = settings.logoVariant === choice.id;
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        onClick={() => void updateSettings({ logoVariant: choice.id })}
                        className={`p-3 rounded-lg border flex flex-col items-center gap-2 text-center cursor-pointer transition-colors ${
                          active
                            ? 'border-[var(--sk-accent)] bg-[var(--sk-accent-soft)]/40'
                            : 'border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)]/60'
                        }`}
                      >
                        <SkouarLogo variant={choice.id} className="w-8 h-8" />
                        <div>
                          <p className="text-xs font-semibold">{choice.label}</p>
                          <p className="text-[11px] text-[var(--sk-muted)]">{choice.note}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[var(--sk-muted)]">
                    Largeur de barre latérale (bureau)
                  </span>
                  <span className="font-mono-tabular font-medium">{settings.sidebarWidth} px</span>
                </div>
                <input
                  type="range"
                  min={208}
                  max={284}
                  step={4}
                  value={settings.sidebarWidth}
                  onChange={(e) =>
                    void updateSettings({ sidebarWidth: Number(e.target.value) })
                  }
                  className="w-full accent-[var(--sk-accent)]"
                />
              </div>

              <div className="pt-5 border-t border-[var(--sk-border)] space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="text-sm font-semibold">Remise à zéro locale</p>
                    <p className="text-xs text-[var(--sk-muted)]">
                      Efface les réglages, documents et copies de sécurité stockés sur cet appareil.
                    </p>
                  </div>
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-red-300 dark:border-red-900 text-red-700 dark:text-red-300 hover:bg-red-50 dark:hover:bg-red-950/40 shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Réinitialiser</span>
                    </button>
                  ) : (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="px-3 py-2 text-xs font-medium rounded-lg border border-[var(--sk-border)] cursor-pointer"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleResetAll()}
                        className="px-3 py-2 text-xs font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                      >
                        Confirmer l’effacement
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {tab === 'backups' && (
            <div className="space-y-4">
              <p className="text-sm text-[var(--sk-muted)] leading-relaxed">
                Skouar sépare strictement vos <strong>exports de documents</strong> (dans chaque
                application) de vos <strong>archives de sauvegarde restaurables</strong> (ici).
              </p>
              <button
                type="button"
                onClick={() => {
                  closeSettings();
                  openBackupModal('suite');
                }}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] hover:bg-[var(--sk-accent-hover)] cursor-pointer"
              >
                <Archive className="w-4 h-4" />
                <span>Ouvrir le gestionnaire de sauvegardes ZIP</span>
              </button>
            </div>
          )}

          {tab === 'diagnostics' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold">Diagnostic ponctuel</h3>
                  <p className="text-xs text-[var(--sk-muted)]">
                    Aucun historique permanent, aucun nom de fichier personnel inclus.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void runLocalDiagnostics().then(setChecks)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[var(--sk-border)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Relancer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyReport()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-[var(--sk-accent)] text-[var(--sk-accent-ink)] cursor-pointer"
                  >
                    {copiedReport ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedReport ? 'Copié' : 'Copier le rapport'}</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-[var(--sk-border)] divide-y divide-[var(--sk-border)]">
                {checks.map((item) => (
                  <div key={item.id} className="px-4 py-3 flex items-start justify-between gap-4">
                    <div className="space-y-0.5">
                      <p className="text-sm font-medium">{item.label}</p>
                      <p className="text-xs text-[var(--sk-muted)]">{item.detail}</p>
                    </div>
                    <span
                      className={`text-xs font-mono-tabular font-semibold shrink-0 ${
                        item.status === 'ok'
                          ? 'text-[var(--sk-accent)]'
                          : item.status === 'limite'
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {item.status === 'ok'
                        ? 'OK'
                        : item.status === 'limite'
                          ? 'Limité'
                          : 'Indisponible'}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
