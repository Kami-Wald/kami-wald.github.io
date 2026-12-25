import { useState, type ReactNode } from 'react';
import {
  Archive,
  HelpCircle,
  Home,
  Inbox,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { AppManifest } from '../core/types';
import { AppIcon } from './AppIcon';
import { SkouarLogo } from './SkouarLogo';
import { useSuite } from './SuiteContext';

interface AppShellProps {
  app: AppManifest;
  contextTitle?: string;
  headerActions?: ReactNode;
  statusLine?: ReactNode;
  onNewAction?: () => void;
  onImportAction?: () => void;
  newLabel?: string;
  importLabel?: string;
  children: ReactNode;
}

export function AppShell({
  app,
  contextTitle,
  headerActions,
  statusLine,
  onNewAction,
  onImportAction,
  newLabel = 'Nouveau',
  importLabel = 'Importer',
  children,
}: AppShellProps) {
  const {
    settings,
    resolvedDark,
    activeSectionId,
    setActiveSectionId,
    goHome,
    setCommandOpen,
    openBackupModal,
    openSettings,
    setHelpOpen,
    updateSettings,
    getInboxForApp,
  } = useSuite();

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  const inboxItems = getInboxForApp(app.id);
  const activeSection =
    app.sidebarSections.find((s) => s.id === activeSectionId) ?? app.sidebarSections[0];

  const toggleTheme = () => {
    void updateSettings({ theme: resolvedDark ? 'light' : 'dark' });
  };

  return (
    <div className="min-h-screen flex bg-[var(--sk-bg)] text-[var(--sk-ink)]">
      {/* Zone 1: Desktop Fixed Common Suite Rail (56px) */}
      <aside
        aria-label="Navigation commune Skouar"
        className="hidden md:flex flex-col items-center justify-between w-14 shrink-0 border-r border-[var(--sk-border)] bg-[var(--sk-surface)] py-3 z-20"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={goHome}
            title="Retour au lanceur Skouar"
            aria-label="Retour au lanceur Skouar"
            className="w-10 h-10 rounded-lg flex items-center justify-center hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
          >
            <SkouarLogo variant={settings.logoVariant} className="w-6 h-6" />
          </button>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title="Recherche & commandes (Ctrl+K)"
            aria-label="Recherche et commandes"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
          >
            <Search className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </button>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => openBackupModal(app.id)}
            title={`Sauvegarder ${app.name} ou toute la suite`}
            aria-label="Sauvegardes de données"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
          >
            <Archive className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={() => setHelpOpen(true)}
            title="Aide & raccourcis clavier"
            aria-label="Aide et raccourcis"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
          >
            <HelpCircle className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </button>
          <button
            type="button"
            onClick={() => openSettings('general')}
            title="Réglages de la suite"
            aria-label="Réglages"
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
          >
            <Settings className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </button>
        </div>
      </aside>

      {/* Zone 2: Desktop Application Sidebar */}
      {!sidebarCollapsed && (
        <aside
          aria-label={`Menu de ${app.name}`}
          style={{ width: `${settings.sidebarWidth}px` }}
          className="hidden md:flex flex-col shrink-0 border-r border-[var(--sk-border)] bg-[var(--sk-surface)]/70"
        >
          <div className="h-14 px-4 flex items-center justify-between border-b border-[var(--sk-border)]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: app.accent }}
              >
                <AppIcon name={app.icon} className="w-4 h-4" />
              </div>
              <span className="font-semibold text-sm tracking-tight truncate">{app.name}</span>
            </div>
            <button
              type="button"
              onClick={() => setSidebarCollapsed(true)}
              title="Replier la barre latérale"
              aria-label="Replier la barre latérale"
              className="w-8 h-8 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
            >
              <PanelLeftClose className="w-4 h-4" />
            </button>
          </div>

          <div className="p-3 space-y-1 flex-1 overflow-y-auto">
            {onNewAction && (
              <button
                type="button"
                onClick={onNewAction}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[var(--sk-muted)]" />
                <span className="truncate">{newLabel}</span>
              </button>
            )}
            {onImportAction && (
              <button
                type="button"
                onClick={onImportAction}
                className="w-full flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-lg text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4 text-[var(--sk-muted)]" />
                <span className="truncate">{importLabel}</span>
              </button>
            )}

            {(onNewAction || onImportAction) && (
              <div className="my-2.5 border-t border-[var(--sk-border)]" />
            )}

            <nav className="space-y-0.5">
              {app.sidebarSections.map((section) => {
                const isActive = section.id === activeSection?.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setActiveSectionId(section.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)] font-semibold'
                        : 'text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]/60 font-medium'
                    }`}
                  >
                    <AppIcon name={section.icon} className="w-4 h-4 shrink-0" />
                    <span className="truncate">{section.label}</span>
                  </button>
                );
              })}
            </nav>

            {inboxItems.length > 0 && (
              <>
                <div className="my-2.5 border-t border-[var(--sk-border)]" />
                <button
                  type="button"
                  onClick={() => setActiveSectionId('__inbox')}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer ${
                    activeSectionId === '__inbox'
                      ? 'bg-[var(--sk-accent-soft)] text-[var(--sk-accent)] font-semibold'
                      : 'text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] font-medium'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Inbox className="w-4 h-4 shrink-0" />
                    <span className="truncate">Boîte de réception</span>
                  </span>
                  <span className="font-mono-tabular text-xs font-semibold">
                    {inboxItems.length}
                  </span>
                </button>
              </>
            )}
          </div>
        </aside>
      )}

      {/* Zone 3: Continuous Header + Workspace Container */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 sticky top-0 z-10 flex items-center justify-between gap-4 px-4 md:px-6 border-b border-[var(--sk-border)] bg-[var(--sk-surface)]/90 backdrop-blur-sm">
          <div className="flex items-center gap-2.5 min-w-0">
            {/* Mobile Home button */}
            <button
              type="button"
              onClick={goHome}
              aria-label="Retour au lanceur Skouar"
              className="md:hidden min-w-[40px] min-h-[40px] -ml-1 rounded-lg flex items-center justify-center hover:bg-[var(--sk-surface-muted)] cursor-pointer"
            >
              <Home className="w-5 h-5" />
            </button>

            {/* Desktop uncollapse sidebar button */}
            {sidebarCollapsed && (
              <button
                type="button"
                onClick={() => setSidebarCollapsed(false)}
                title="Afficher la barre latérale"
                aria-label="Afficher la barre latérale"
                className="hidden md:flex w-9 h-9 rounded-lg items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <div className="flex items-center gap-2 min-w-0">
              <div
                className="md:hidden w-6 h-6 rounded-md flex items-center justify-center text-white shrink-0"
                style={{ backgroundColor: app.accent }}
              >
                <AppIcon name={app.icon} className="w-3.5 h-3.5" />
              </div>
              <h1 className="text-sm md:text-base font-semibold tracking-tight truncate">
                {contextTitle ??
                  (activeSectionId === '__inbox'
                    ? `${app.name} · Boîte de réception`
                    : `${app.name}${activeSection ? ` · ${activeSection.label}` : ''}`)}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerActions}

            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              aria-label="Rechercher (Ctrl+K)"
              className="md:hidden min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] cursor-pointer"
            >
              <Search className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              title={resolvedDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              aria-label={resolvedDark ? 'Passer en mode clair' : 'Passer en mode sombre'}
              className="w-9 h-9 rounded-lg flex items-center justify-center text-[var(--sk-muted)] hover:text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)] transition-colors cursor-pointer"
            >
              {resolvedDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Workspace Canvas */}
        <main className="flex-1 overflow-y-auto p-4 md:p-8 pb-24 md:pb-8">{children}</main>

        {/* Optional Desktop Status Line */}
        {statusLine && (
          <footer className="hidden md:flex items-center justify-between px-6 h-9 border-t border-[var(--sk-border)] bg-[var(--sk-surface)]/60 text-xs text-[var(--sk-muted)] font-mono-tabular">
            {statusLine}
          </footer>
        )}
      </div>

      {/* Mobile / Android Fixed Thumb Bottom Navigation Bar */}
      <nav
        aria-label={`Navigation mobile ${app.name}`}
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--sk-border)] bg-[var(--sk-surface)]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-4 h-16 items-center">
          {app.mobileTabs.slice(0, 3).map((tab) => {
            const isActive = activeSectionId === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSectionId(tab.id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer ${
                  isActive ? 'text-[var(--sk-accent)]' : 'text-[var(--sk-muted)]'
                }`}
              >
                <AppIcon name={tab.icon} className="w-5 h-5" />
                <span className="text-[11px] font-medium leading-none truncate max-w-[72px]">
                  {tab.label}
                </span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="min-h-[44px] flex flex-col items-center justify-center gap-1 text-[var(--sk-muted)] cursor-pointer relative"
          >
            <Menu className="w-5 h-5" />
            <span className="text-[11px] font-medium leading-none">
              Plus{inboxItems.length > 0 ? ` (${inboxItems.length})` : ''}
            </span>
          </button>
        </div>
      </nav>

      {/* Mobile Bottom Sheet Drawer ("Plus") */}
      {mobileDrawerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Menu complet ${app.name}`}
          onClick={() => setMobileDrawerOpen(false)}
          className="md:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-end"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full rounded-t-2xl border-t border-[var(--sk-border)] bg-[var(--sk-surface)] p-5 pb-8 space-y-4 max-h-[82vh] overflow-y-auto"
          >
            <div className="w-10 h-1 rounded-full bg-[var(--sk-border-strong)] mx-auto" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center text-white"
                  style={{ backgroundColor: app.accent }}
                >
                  <AppIcon name={app.icon} className="w-4 h-4" />
                </div>
                <span className="font-semibold text-base">{app.name}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label="Fermer le menu"
                className="min-w-[44px] min-h-[44px] rounded-lg flex items-center justify-center text-[var(--sk-muted)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1">
              {app.sidebarSections.map((section) => (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => {
                    setActiveSectionId(section.id);
                    setMobileDrawerOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-sm font-medium hover:bg-[var(--sk-surface-muted)]"
                >
                  <AppIcon name={section.icon} className="w-4 h-4 text-[var(--sk-muted)]" />
                  <span>{section.label}</span>
                </button>
              ))}

              {inboxItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveSectionId('__inbox');
                    setMobileDrawerOpen(false);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-lg flex items-center justify-between text-sm font-semibold text-[var(--sk-accent)] bg-[var(--sk-accent-soft)]"
                >
                  <span className="flex items-center gap-3">
                    <Inbox className="w-4 h-4" />
                    <span>Boîte de réception</span>
                  </span>
                  <span className="font-mono-tabular">{inboxItems.length}</span>
                </button>
              )}
            </div>

            <div className="border-t border-[var(--sk-border)] pt-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  openBackupModal(app.id);
                }}
                className="w-full min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-sm font-medium hover:bg-[var(--sk-surface-muted)]"
              >
                <Archive className="w-4 h-4 text-[var(--sk-muted)]" />
                <span>Sauvegarder / Restaurer</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  openSettings('general');
                }}
                className="w-full min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-sm font-medium hover:bg-[var(--sk-surface-muted)]"
              >
                <Settings className="w-4 h-4 text-[var(--sk-muted)]" />
                <span>Réglages Skouar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileDrawerOpen(false);
                  goHome();
                }}
                className="w-full min-h-[44px] px-3 rounded-lg flex items-center gap-3 text-sm font-medium hover:bg-[var(--sk-surface-muted)]"
              >
                <Home className="w-4 h-4 text-[var(--sk-muted)]" />
                <span>Retour au lanceur</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
