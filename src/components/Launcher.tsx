import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ChevronRight,
  Clock,
  Command,
  GripVertical,
  Inbox,
  LayoutGrid,
  List,
  Moon,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import {
  APP_REGISTRY,
  DEFAULT_APP_ORDER,
  DOMAIN_LABELS,
  getAppById,
  matchAppsForFile,
} from '../core/registry';
import { formatBytes, getStorageQuota } from '../core/storage';
import type { AppDomain, AppId, AppManifest } from '../core/types';
import { AppIcon } from './AppIcon';
import { SkouarLogo } from './SkouarLogo';
import { useSuite } from './SuiteContext';

const DOMAINS: Array<AppDomain | 'all'> = [
  'all',
  'ecrire',
  'organiser',
  'utilitaires',
  'creer',
  'quotidien',
];

export function Launcher() {
  const {
    settings,
    resolvedDark,
    recents,
    openApp,
    updateSettings,
    setCommandOpen,
    openSettings,
    openBackupModal,
    openLegal,
    dismissRecent,
    routeFileToApp,
    getInboxForApp,
    notify,
  } = useSuite();

  const [query, setQuery] = useState('');
  const [domain, setDomain] = useState<AppDomain | 'all'>('all');
  const [editMode, setEditMode] = useState(false);
  const [draggedId, setDraggedId] = useState<AppId | null>(null);
  const [isFileDragging, setIsFileDragging] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [usageText, setUsageText] = useState<string>('Stockage local actif');

  const dragCounter = useRef(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    void getStorageQuota().then(({ usage }) => {
      if (usage !== null) {
        setUsageText(`Stockage local · ${formatBytes(usage)} utilisés`);
      }
    });
  }, []);

  // Global drag-and-drop listeners for Universal Drop-to-Route on launcher
  useEffect(() => {
    const hasFiles = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounter.current += 1;
      setIsFileDragging(true);
    };
    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };
    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragCounter.current = Math.max(0, dragCounter.current - 1);
      if (dragCounter.current === 0) setIsFileDragging(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounter.current = 0;
      setIsFileDragging(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) setPendingFile(file);
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  const orderedApps = useMemo(() => {
    const order = settings.appOrder.length > 0 ? settings.appOrder : DEFAULT_APP_ORDER;
    return order
      .map((id) => APP_REGISTRY.find((a) => a.id === id))
      .filter((a): a is AppManifest => Boolean(a));
  }, [settings.appOrder]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return orderedApps.filter((app) => {
      if (domain !== 'all' && app.domain !== domain) return false;
      if (!q) return true;
      return (
        app.name.toLowerCase().includes(q) ||
        app.tagline.toLowerCase().includes(q) ||
        (app.lightweightAlternativeTo?.toLowerCase().includes(q) ?? false) ||
        (app.legacyName?.toLowerCase().includes(q) ?? false) ||
        DOMAIN_LABELS[app.domain].toLowerCase().includes(q)
      );
    });
  }, [orderedApps, domain, query]);

  const readyApps = useMemo(
    () => filteredApps.filter((app) => app.status === 'ready'),
    [filteredApps],
  );

  const plannedApps = useMemo(
    () => filteredApps.filter((app) => app.status !== 'ready'),
    [filteredApps],
  );

  const pinnedApps = useMemo(() => {
    if (query.trim().length > 0 || domain !== 'all' || editMode) return [];
    return settings.pinnedApps
      .map((id) => APP_REGISTRY.find((a) => a.id === id))
      .filter((a): a is AppManifest => Boolean(a));
  }, [settings.pinnedApps, query, domain, editMode]);

  const matchedAppsForPendingFile = useMemo(() => {
    if (!pendingFile) return [];
    return matchAppsForFile(pendingFile);
  }, [pendingFile]);

  const moveApp = (id: AppId, direction: -1 | 1) => {
    const list = [...settings.appOrder];
    const index = list.indexOf(id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    void updateSettings({ appOrder: list });
  };

  const reorderByDrop = (sourceId: AppId, targetId: AppId) => {
    if (sourceId === targetId) return;
    const list = [...settings.appOrder];
    const fromIdx = list.indexOf(sourceId);
    const toIdx = list.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = list.splice(fromIdx, 1);
    list.splice(toIdx, 0, moved);
    void updateSettings({ appOrder: list });
  };

  const togglePin = (id: AppId) => {
    const exists = settings.pinnedApps.includes(id);
    const next = exists
      ? settings.pinnedApps.filter((x) => x !== id)
      : [...settings.pinnedApps, id].slice(0, 6);
    void updateSettings({ pinnedApps: next });
  };

  const resetOrder = () => {
    void updateSettings({ appOrder: [...DEFAULT_APP_ORDER] });
    notify('Ordre initial des applications rétabli.', 'info');
  };

  const toggleTheme = () => {
    void updateSettings({ theme: resolvedDark ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--sk-bg)] text-[var(--sk-ink)]">
      {/* Light Top Header */}
      <header className="border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="max-w-6xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <SkouarLogo variant={settings.logoVariant} className="w-7 h-7" />
            <span className="font-display text-2xl font-bold tracking-tight whitespace-nowrap">
              Skouar<span style={{ color: 'var(--sk-accent)' }}>.</span>
            </span>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Déposer un fichier pour l’ouvrir dans la bonne application"
              className="inline-flex items-center gap-2 min-h-[40px] px-3 text-xs font-medium rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:bg-[var(--sk-surface-muted)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="w-4 h-4 text-[var(--sk-muted)]" />
              <span className="hidden sm:inline">Déposer un fichier</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setPendingFile(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              onClick={() => openBackupModal('suite')}
              title="Sauvegardes et restauration"
              aria-label="Sauvegardes et restauration"
              className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
            >
              <Archive className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={resolvedDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              aria-label={resolvedDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
            >
              {resolvedDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => openSettings('general')}
              title="Réglages Skouar"
              aria-label="Réglages Skouar"
              className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 md:px-8 py-6 md:py-9 space-y-7">
        {/* Free / Offline Commitment Strip */}
        <section
          aria-label="Engagements Skouar"
          className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2.5"
        >
          <div className="flex items-start sm:items-center gap-2.5 text-xs">
            <ShieldCheck className="w-4 h-4 text-[var(--sk-accent)] shrink-0 mt-0.5 sm:mt-0" />
            <p className="text-[var(--sk-muted)] leading-relaxed">
              <span className="font-semibold text-[var(--sk-ink)]">100 % gratuit</span>
              <span aria-hidden="true"> · </span>
              <span>Sans pub</span>
              <span aria-hidden="true"> · </span>
              <span>Sans création de compte</span>
              <span aria-hidden="true"> · </span>
              <span>Sans traceur</span>
              <span aria-hidden="true"> · </span>
              <span className="font-medium text-[var(--sk-ink)]">
                Totalement utilisable hors ligne
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={() => openLegal('about')}
            className="text-xs font-medium text-[var(--sk-accent)] hover:underline cursor-pointer whitespace-nowrap shrink-0"
          >
            Nos engagements
          </button>
        </section>

        {/* Search + View Controls Row */}
        <section className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search className="w-4 h-4 text-[var(--sk-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Rechercher une application ou glisser un fichier ici…"
              aria-label="Rechercher une application"
              className="w-full h-11 pl-10 pr-24 text-sm rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:border-[var(--sk-accent)] transition-colors"
            />
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title="Ouvrir la palette de commandes globale"
              className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono-tabular font-medium rounded-md border border-[var(--sk-border)] bg-[var(--sk-bg)] text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <Command className="w-3 h-3" />
              <span>Ctrl+K</span>
            </button>
          </div>

          <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
            <div
              role="group"
              aria-label="Présentation du lanceur"
              className="inline-flex items-center p-1 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)]"
            >
              <button
                type="button"
                onClick={() => void updateSettings({ launcherView: 'tiles' })}
                aria-pressed={settings.launcherView === 'tiles'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  settings.launcherView === 'tiles'
                    ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Tuiles</span>
              </button>
              <button
                type="button"
                onClick={() => void updateSettings({ launcherView: 'list' })}
                aria-pressed={settings.launcherView === 'list'}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  settings.launcherView === 'list'
                    ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                    : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                <span>Liste</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setEditMode((prev) => !prev)}
              aria-pressed={editMode}
              className={`inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                editMode
                  ? 'border-[var(--sk-accent)] bg-[var(--sk-accent)] text-[var(--sk-accent-ink)]'
                  : 'border-[var(--sk-border)] bg-[var(--sk-surface)] text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>{editMode ? 'Terminer' : 'Réorganiser'}</span>
            </button>
          </div>
        </section>

        {/* Edit mode helper strip */}
        {editMode && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] text-xs">
            <span className="text-[var(--sk-muted)]">
              Glissez les cartes ou utilisez les flèches pour réordonner. L’épingle fixe vos outils
              favoris en haut du lanceur.
            </span>
            <button
              type="button"
              onClick={resetOrder}
              className="inline-flex items-center gap-1.5 font-medium text-[var(--sk-ink)] hover:text-[var(--sk-accent)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Rétablir l’ordre initial</span>
            </button>
          </div>
        )}

        {/* Domain Filter Bar */}
        <nav
          aria-label="Filtrer par domaine"
          className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-[var(--sk-border)]"
        >
          {DOMAINS.map((item) => {
            const active = domain === item;
            return (
              <button
                key={item}
                type="button"
                onClick={() => setDomain(item)}
                className={`px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer border-b-2 -mb-[5px] ${
                  active
                    ? 'border-[var(--sk-accent)] text-[var(--sk-ink)] font-semibold'
                    : 'border-transparent text-[var(--sk-muted)] hover:text-[var(--sk-ink)]'
                }`}
              >
                {DOMAIN_LABELS[item]}
              </button>
            );
          })}
        </nav>

        {/* Multi-App Resume Strip */}
        {recents.length > 0 && !editMode && !query.trim() && (
          <section aria-label="Reprendre une activité" className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[var(--sk-muted)]">Reprendre</h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {recents.slice(0, 3).map((item) => {
                const app = getAppById(item.appId);
                return (
                  <div
                    key={item.id}
                    className="group flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => openApp(item.appId, undefined, item.meta)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div
                        className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: app.accent }}
                      >
                        <AppIcon name={app.icon} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{item.title}</p>
                        <p className="text-xs text-[var(--sk-muted)] truncate">
                          {app.name} · {item.subtitle}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => void dismissRecent(item.id)}
                      aria-label={`Retirer ${item.title} des éléments récents`}
                      className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] opacity-0 group-hover:opacity-100 focus:opacity-100 hover:bg-[var(--sk-surface-muted)] cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Pinned Favorites Strip */}
        {pinnedApps.length > 0 && (
          <section aria-label="Applications épinglées" className="space-y-2.5">
            <h2 className="text-xs font-semibold text-[var(--sk-muted)]">Épinglées</h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {pinnedApps.map((app) => {
                const inboxCount = getInboxForApp(app.id).length;
                const isReady = app.status === 'ready';
                return (
                  <button
                    key={`pin-${app.id}`}
                    type="button"
                    onClick={() => openApp(app.id)}
                    className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border transition-colors text-left cursor-pointer ${
                      isReady
                        ? 'border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)]'
                        : 'border-dashed border-[var(--sk-border)] bg-[var(--sk-bg)]/50 hover:bg-[var(--sk-surface)]/70'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 ${
                        isReady ? '' : 'opacity-55 saturate-50'
                      }`}
                      style={{ backgroundColor: app.accent }}
                    >
                      <AppIcon name={app.icon} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <span
                        className={`text-sm font-semibold truncate block ${
                          isReady ? '' : 'text-[var(--sk-ink)]/75'
                        }`}
                      >
                        {app.name}
                      </span>
                      {inboxCount > 0 ? (
                        <span className="text-[11px] font-medium text-[var(--sk-accent)]">
                          {inboxCount} reçu{inboxCount > 1 ? 's' : ''}
                        </span>
                      ) : !isReady ? (
                        <span className="text-[11px] text-[var(--sk-muted)]">À venir</span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Main Applications Grid or List */}
        <section aria-label="Applications de la suite" className="space-y-6">
          {filteredApps.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)] bg-[var(--sk-surface)] p-10 text-center space-y-2">
              <p className="text-sm font-medium">Aucune application ne correspond à « {query} ».</p>
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setDomain('all');
                }}
                className="text-xs font-medium text-[var(--sk-accent)] hover:underline cursor-pointer"
              >
                Afficher toute la suite
              </button>
            </div>
          ) : editMode ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-semibold text-[var(--sk-muted)]">
                  {domain === 'all' ? 'Toutes les applications' : DOMAIN_LABELS[domain]} ·{' '}
                  <span className="font-mono-tabular">{filteredApps.length}</span>
                </h2>
              </div>

              {settings.launcherView === 'tiles' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                  {filteredApps.map((app, index) => {
                    const pinned = settings.pinnedApps.includes(app.id);
                    const isReady = app.status === 'ready';

                    return (
                      <div
                        key={app.id}
                        draggable
                        onDragStart={() => setDraggedId(app.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (draggedId) {
                            reorderByDrop(draggedId, app.id);
                            setDraggedId(null);
                          }
                        }}
                        className={`group relative rounded-xl border border-dashed transition-colors ${
                          isReady
                            ? 'border-[var(--sk-border-strong)] bg-[var(--sk-surface)]'
                            : 'border-[var(--sk-border)] bg-[var(--sk-bg)]/50'
                        }`}
                      >
                        <div className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <GripVertical className="w-4 h-4 text-[var(--sk-muted)] shrink-0 cursor-grab" />
                              <div
                                className={`w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0 ${
                                  isReady ? '' : 'opacity-55 saturate-50'
                                }`}
                                style={{ backgroundColor: app.accent }}
                              >
                                <AppIcon name={app.icon} className="w-4 h-4" />
                              </div>
                              <div className="min-w-0">
                                <span
                                  className={`text-sm font-semibold truncate block ${
                                    isReady ? '' : 'text-[var(--sk-ink)]/75'
                                  }`}
                                >
                                  {app.name}
                                </span>
                                {!isReady && (
                                  <span className="text-[10px] text-[var(--sk-muted)] block">
                                    À venir
                                  </span>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => togglePin(app.id)}
                              title={pinned ? 'Retirer des épingles' : 'Épingler en haut'}
                              aria-label={pinned ? 'Retirer des épingles' : 'Épingler en haut'}
                              className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer ${
                                pinned
                                  ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)]'
                                  : 'text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)]'
                              }`}
                            >
                              {pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                            </button>
                          </div>
                          <div className="flex items-center justify-end gap-1 pt-1 border-t border-[var(--sk-border)]">
                            <button
                              type="button"
                              onClick={() => moveApp(app.id, -1)}
                              disabled={index === 0}
                              aria-label={`Déplacer ${app.name} vers le début`}
                              className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowUp className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveApp(app.id, 1)}
                              disabled={index === filteredApps.length - 1}
                              aria-label={`Déplacer ${app.name} vers la fin`}
                              className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] disabled:opacity-30 cursor-pointer"
                            >
                              <ArrowDown className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] divide-y divide-[var(--sk-border)] overflow-hidden">
                  {filteredApps.map((app, index) => {
                    const pinned = settings.pinnedApps.includes(app.id);
                    const isReady = app.status === 'ready';

                    return (
                      <div
                        key={app.id}
                        className={`flex items-center justify-between gap-3 px-4 py-3 ${
                          isReady ? '' : 'bg-[var(--sk-bg)]/40'
                        }`}
                      >
                        <div className="flex items-center gap-3.5 min-w-0 flex-1">
                          <div
                            className={`w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0 ${
                              isReady ? '' : 'opacity-55 saturate-50'
                            }`}
                            style={{ backgroundColor: app.accent }}
                          >
                            <AppIcon name={app.icon} className="w-[18px] h-[18px]" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span
                                className={`text-sm font-semibold ${
                                  isReady ? '' : 'text-[var(--sk-ink)]/75'
                                }`}
                              >
                                {app.name}
                              </span>
                              <span className="text-xs text-[var(--sk-muted)]">
                                {DOMAIN_LABELS[app.domain]}
                              </span>
                              {!isReady && (
                                <span className="text-xs text-[var(--sk-muted)]">· À venir</span>
                              )}
                            </div>
                            <p className="text-xs text-[var(--sk-muted)] truncate">{app.tagline}</p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => togglePin(app.id)}
                            aria-label={pinned ? 'Désépingler' : 'Épingler'}
                            className={`w-8 h-8 rounded-md flex items-center justify-center cursor-pointer ${
                              pinned ? 'text-[var(--sk-accent)]' : 'text-[var(--sk-muted)]'
                            }`}
                          >
                            {pinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => moveApp(app.id, -1)}
                            disabled={index === 0}
                            aria-label="Monter"
                            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveApp(app.id, 1)}
                            disabled={index === filteredApps.length - 1}
                            aria-label="Descendre"
                            className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Ready / Available Applications */}
              {readyApps.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-[var(--sk-ink)]">
                      {domain === 'all'
                        ? 'Applications disponibles'
                        : `${DOMAIN_LABELS[domain]} · Disponibles`}{' '}
                      · <span className="font-mono-tabular text-[var(--sk-muted)]">{readyApps.length}</span>
                    </h2>
                  </div>

                  {settings.launcherView === 'tiles' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                      {readyApps.map((app) => {
                        const inboxCount = getInboxForApp(app.id).length;

                        return (
                          <div
                            key={app.id}
                            className="group relative rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] hover:border-[var(--sk-border-strong)] hover:-translate-y-0.5 transition-all"
                          >
                            <button
                              type="button"
                              onClick={() => openApp(app.id)}
                              className="w-full h-full p-4 text-left flex flex-col gap-3 cursor-pointer rounded-xl"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div
                                  className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs"
                                  style={{ backgroundColor: app.accent }}
                                >
                                  <AppIcon name={app.icon} className="w-5 h-5" />
                                </div>
                                <div className="flex items-center gap-1.5 text-[11px] text-[var(--sk-muted)]">
                                  {inboxCount > 0 && (
                                    <span className="inline-flex items-center gap-1 font-medium text-[var(--sk-accent)]">
                                      <Inbox className="w-3.5 h-3.5" />
                                      <span className="font-mono-tabular">{inboxCount}</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="space-y-1.5 flex-1 flex flex-col">
                                <h3 className="text-sm font-semibold tracking-tight group-hover:text-[var(--sk-accent)] transition-colors">
                                  {app.name}
                                </h3>
                                <p className="text-xs text-[var(--sk-muted)] leading-relaxed line-clamp-2">
                                  {app.tagline}
                                </p>
                                {app.lightweightAlternativeTo && (
                                  <p className="pt-1.5 mt-auto text-[11px] text-[var(--sk-muted)]/85 border-t border-[var(--sk-border)]/70 leading-snug">
                                    <span className="font-medium text-[var(--sk-ink)]/70">
                                      Alternative légère à :
                                    </span>{' '}
                                    {app.lightweightAlternativeTo}
                                  </p>
                                )}
                              </div>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] divide-y divide-[var(--sk-border)] overflow-hidden">
                      {readyApps.map((app) => {
                        const inboxCount = getInboxForApp(app.id).length;

                        return (
                          <div
                            key={app.id}
                            className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--sk-surface-muted)]/50 transition-colors"
                          >
                            <button
                              type="button"
                              onClick={() => openApp(app.id)}
                              className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <div
                                className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0 shadow-xs"
                                style={{ backgroundColor: app.accent }}
                              >
                                <AppIcon name={app.icon} className="w-[18px] h-[18px]" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-semibold">{app.name}</span>
                                  <span className="text-xs text-[var(--sk-muted)]">
                                    {DOMAIN_LABELS[app.domain]}
                                  </span>
                                  {inboxCount > 0 && (
                                    <span className="text-xs font-medium text-[var(--sk-accent)]">
                                      · {inboxCount} en réception
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[var(--sk-muted)] truncate">
                                  {app.tagline}
                                </p>
                                {app.lightweightAlternativeTo && (
                                  <p className="text-[11px] text-[var(--sk-muted)]/80 truncate mt-0.5">
                                    Alternative légère à : {app.lightweightAlternativeTo}
                                  </p>
                                )}
                              </div>
                            </button>
                            <ChevronRight className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Planned / Upcoming Applications */}
              {plannedApps.length > 0 && (
                <div
                  className={`space-y-3 ${
                    readyApps.length > 0 ? 'pt-5 border-t border-[var(--sk-border)]/70' : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold text-[var(--sk-muted)]">
                      {domain === 'all'
                        ? 'En préparation · À venir'
                        : `${DOMAIN_LABELS[domain]} · À venir`}{' '}
                      · <span className="font-mono-tabular">{plannedApps.length}</span>
                    </h2>
                  </div>

                  {settings.launcherView === 'tiles' ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3.5">
                      {plannedApps.map((app) => (
                        <div
                          key={app.id}
                          className="group relative rounded-xl border border-dashed border-[var(--sk-border-strong)]/80 bg-[var(--sk-bg)]/50 hover:bg-[var(--sk-surface)]/80 hover:border-[var(--sk-border-strong)] transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => openApp(app.id)}
                            className="w-full h-full p-4 text-left flex flex-col gap-3 cursor-pointer rounded-xl"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div
                                className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0 opacity-50 saturate-50 group-hover:opacity-75 transition-opacity"
                                style={{ backgroundColor: app.accent }}
                              >
                                <AppIcon name={app.icon} className="w-5 h-5" />
                              </div>
                              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--sk-muted)] pt-0.5">
                                <Clock className="w-3 h-3" />
                                <span>À venir</span>
                              </span>
                            </div>

                            <div className="space-y-1.5 flex-1 flex flex-col">
                              <h3 className="text-sm font-semibold tracking-tight text-[var(--sk-ink)]/75 group-hover:text-[var(--sk-ink)] transition-colors">
                                {app.name}
                              </h3>
                              <p className="text-xs text-[var(--sk-muted)]/90 leading-relaxed line-clamp-2">
                                {app.tagline}
                              </p>
                              {app.lightweightAlternativeTo && (
                                <p className="pt-1.5 mt-auto text-[11px] text-[var(--sk-muted)]/75 border-t border-dashed border-[var(--sk-border)]/70 leading-snug">
                                  <span className="font-medium text-[var(--sk-ink)]/60">
                                    Alternative légère à :
                                  </span>{' '}
                                  {app.lightweightAlternativeTo}
                                </p>
                              )}
                            </div>
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-[var(--sk-border-strong)]/80 bg-[var(--sk-bg)]/40 divide-y divide-dashed divide-[var(--sk-border)] overflow-hidden">
                      {plannedApps.map((app) => (
                        <div
                          key={app.id}
                          className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-[var(--sk-surface)]/70 transition-colors"
                        >
                          <button
                            type="button"
                            onClick={() => openApp(app.id)}
                            className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <div
                              className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0 opacity-50 saturate-50"
                              style={{ backgroundColor: app.accent }}
                            >
                              <AppIcon name={app.icon} className="w-[18px] h-[18px]" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2">
                                <span className="text-sm font-semibold text-[var(--sk-ink)]/75">
                                  {app.name}
                                </span>
                                <span className="text-xs text-[var(--sk-muted)]">
                                  {DOMAIN_LABELS[app.domain]}
                                </span>
                              </div>
                              <p className="text-xs text-[var(--sk-muted)]/90 truncate">
                                {app.tagline}
                              </p>
                              {app.lightweightAlternativeTo && (
                                <p className="text-[11px] text-[var(--sk-muted)]/75 truncate mt-0.5">
                                  Alternative légère à : {app.lightweightAlternativeTo}
                                </p>
                              )}
                            </div>
                          </button>
                          <div className="flex items-center gap-2 shrink-0 text-xs text-[var(--sk-muted)]">
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium">
                              <Clock className="w-3 h-3" />
                              <span>À venir</span>
                            </span>
                            <ChevronRight className="w-4 h-4 shrink-0" />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </main>

      {/* Discreet Local-First & Legal Footer */}
      <footer className="border-t border-[var(--sk-border)] mt-auto bg-[var(--sk-surface)]/50">
        <div className="max-w-6xl mx-auto px-4 md:px-8 py-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-xs text-[var(--sk-muted)]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-medium text-[var(--sk-ink)]">
              © {new Date().getFullYear()} Kami Wald · Tous droits réservés
            </span>
            <span aria-hidden="true">·</span>
            <span>Vos données restent sur cet appareil</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{usageText}</span>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <button
              type="button"
              onClick={() => openLegal('privacy')}
              className="hover:text-[var(--sk-ink)] transition-colors cursor-pointer"
            >
              Confidentialité
            </button>
            <button
              type="button"
              onClick={() => openLegal('terms')}
              className="hover:text-[var(--sk-ink)] transition-colors cursor-pointer"
            >
              CGU &amp; Santé
            </button>
            <button
              type="button"
              onClick={() => openLegal('legal')}
              className="hover:text-[var(--sk-ink)] transition-colors cursor-pointer"
            >
              Mentions légales &amp; Contact
            </button>
            <button
              type="button"
              onClick={() => openBackupModal('suite')}
              className="hover:text-[var(--sk-ink)] transition-colors cursor-pointer"
            >
              Sauvegardes
            </button>
            <button
              type="button"
              onClick={() => openSettings('diagnostics')}
              className="hover:text-[var(--sk-ink)] transition-colors cursor-pointer"
            >
              Diagnostic
            </button>
          </div>
        </div>
      </footer>

      {/* Dragging File Full-Screen Drop Overlay */}
      {isFileDragging && (
        <div className="fixed inset-0 z-50 bg-[var(--sk-bg)]/90 backdrop-blur-xs flex items-center justify-center p-6 pointer-events-none">
          <div className="max-w-md w-full rounded-2xl border-2 border-dashed border-[var(--sk-accent)] bg-[var(--sk-surface)] p-10 text-center space-y-3">
            <div className="w-12 h-12 rounded-xl bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] mx-auto flex items-center justify-center">
              <Upload className="w-6 h-6" />
            </div>
            <p className="text-base font-semibold">Déposez votre fichier ici</p>
            <p className="text-xs text-[var(--sk-muted)] leading-relaxed">
              Skouar détecte le format et vous propose directement l’application adaptée (Marge,
              Focale, Presse, Grille, Plume…).
            </p>
          </div>
        </div>
      )}

      {/* Universal Drop-to-Route Destination Modal */}
      {pendingFile && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Choisir une application pour ce fichier"
          onClick={() => setPendingFile(null)}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-lg w-full rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-[var(--sk-border)] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-[var(--sk-muted)]">Routage universel</p>
                <h2 className="text-sm font-semibold truncate">{pendingFile.name}</h2>
              </div>
              <button
                type="button"
                onClick={() => setPendingFile(null)}
                aria-label="Annuler le dépôt"
                className="w-8 h-8 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <p className="text-xs text-[var(--sk-muted)] font-mono-tabular">
                {pendingFile.type || 'Format détecté par extension'} ·{' '}
                {formatBytes(pendingFile.size)}
              </p>

              <div className="space-y-2">
                {matchedAppsForPendingFile.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => {
                      const file = pendingFile;
                      setPendingFile(null);
                      routeFileToApp(file, app.id, 'launcher');
                    }}
                    className="w-full flex items-center justify-between gap-3 p-3 rounded-lg border border-[var(--sk-border)] hover:border-[var(--sk-accent)] hover:bg-[var(--sk-surface-muted)]/60 transition-colors text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
                        style={{ backgroundColor: app.accent }}
                      >
                        <AppIcon name={app.icon} className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{app.name}</p>
                        <p className="text-xs text-[var(--sk-muted)] truncate">{app.tagline}</p>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
