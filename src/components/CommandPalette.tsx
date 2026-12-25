import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  ArrowRight,
  Home,
  Moon,
  Palette,
  Search,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import { APP_REGISTRY, DOMAIN_LABELS, getAppById } from '../core/registry';
import { AppIcon } from './AppIcon';
import { useSuite } from './SuiteContext';

interface PaletteCommand {
  id: string;
  group: 'Contexte' | 'Applications' | 'Reprendre' | 'Actions';
  label: string;
  subtitle?: string;
  accent?: string;
  iconName?: string;
  customIcon?: 'home' | 'theme' | 'backup' | 'settings' | 'diagnostics' | 'accent';
  run: () => void;
}

export function CommandPalette() {
  const {
    commandOpen,
    setCommandOpen,
    activeAppId,
    recents,
    settings,
    resolvedDark,
    openApp,
    goHome,
    updateSettings,
    openSettings,
    openBackupModal,
    notify,
  } = useSuite();

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (commandOpen) {
      setQuery('');
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [commandOpen]);

  const commands = useMemo<PaletteCommand[]>(() => {
    const items: PaletteCommand[] = [];

    if (activeAppId) {
      const currentApp = getAppById(activeAppId);
      items.push({
        id: 'go-home',
        group: 'Contexte',
        label: 'Retour au lanceur Skouar',
        subtitle: `Quitter ${currentApp.name}`,
        customIcon: 'home',
        run: () => goHome(),
      });
      for (const qa of currentApp.quickActions) {
        items.push({
          id: `qa-${qa.id}`,
          group: 'Contexte',
          label: qa.label,
          subtitle: currentApp.name,
          accent: currentApp.accent,
          iconName: currentApp.icon,
          run: () => {
            openApp(currentApp.id, qa.sectionId, { quickAction: qa.id });
            notify(`Ouverture : ${qa.label}`, 'info');
          },
        });
      }
    }

    for (const recent of recents.slice(0, 4)) {
      const app = getAppById(recent.appId);
      items.push({
        id: `recent-${recent.id}`,
        group: 'Reprendre',
        label: recent.title,
        subtitle: `${app.name} · ${recent.subtitle}`,
        accent: app.accent,
        iconName: app.icon,
        run: () => openApp(recent.appId),
      });
    }

    for (const app of APP_REGISTRY) {
      items.push({
        id: `app-${app.id}`,
        group: 'Applications',
        label: app.name,
        subtitle: `${DOMAIN_LABELS[app.domain]} · ${app.tagline}`,
        accent: app.accent,
        iconName: app.icon,
        run: () => openApp(app.id),
      });
    }

    items.push(
      {
        id: 'suite-theme',
        group: 'Actions',
        label: resolvedDark ? 'Passer en mode clair' : 'Passer en mode sombre',
        subtitle: 'Apparence Skouar',
        customIcon: 'theme',
        run: () => void updateSettings({ theme: resolvedDark ? 'light' : 'dark' }),
      },
      {
        id: 'suite-accent',
        group: 'Actions',
        label:
          settings.accent === 'sapin'
            ? 'Basculer l’accent sur Vermillon Atelier'
            : 'Basculer l’accent sur Vert Sapin',
        subtitle: 'Charte hybride',
        customIcon: 'accent',
        run: () =>
          void updateSettings({
            accent: settings.accent === 'sapin' ? 'vermillon' : 'sapin',
          }),
      },
      {
        id: 'suite-backup',
        group: 'Actions',
        label: activeAppId
          ? `Sauvegarder ${getAppById(activeAppId).name} ou la suite`
          : 'Sauvegarder / Restaurer Skouar',
        subtitle: 'Archive ZIP locale',
        customIcon: 'backup',
        run: () => openBackupModal(activeAppId ?? 'suite'),
      },
      {
        id: 'suite-diagnostics',
        group: 'Actions',
        label: 'Ouvrir le diagnostic local',
        subtitle: 'Stockage, OPFS, hors-ligne',
        customIcon: 'diagnostics',
        run: () => openSettings('diagnostics'),
      },
      {
        id: 'suite-settings',
        group: 'Actions',
        label: 'Ouvrir les réglages',
        subtitle: 'Thème, sauvegardes et diagnostic',
        customIcon: 'settings',
        run: () => openSettings('general'),
      },
    );

    return items;
  }, [
    activeAppId,
    goHome,
    notify,
    openApp,
    openBackupModal,
    openSettings,
    recents,
    resolvedDark,
    settings.accent,
    updateSettings,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands.slice(0, 12);
    return commands.filter(
      (cmd) =>
        cmd.label.toLowerCase().includes(q) ||
        (cmd.subtitle?.toLowerCase().includes(q) ?? false) ||
        cmd.group.toLowerCase().includes(q),
    );
  }, [commands, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  if (!commandOpen) return null;

  const execute = (cmd: PaletteCommand | undefined) => {
    if (!cmd) return;
    setCommandOpen(false);
    cmd.run();
  };

  const renderLeadingIcon = (cmd: PaletteCommand) => {
    if (cmd.iconName && cmd.accent) {
      return (
        <div
          className="w-7 h-7 rounded-md flex items-center justify-center text-white shrink-0"
          style={{ backgroundColor: cmd.accent }}
        >
          <AppIcon name={cmd.iconName} className="w-3.5 h-3.5" />
        </div>
      );
    }
    const cls = 'w-4 h-4 text-[var(--sk-muted)]';
    return (
      <div className="w-7 h-7 rounded-md flex items-center justify-center bg-[var(--sk-surface-muted)] shrink-0">
        {cmd.customIcon === 'home' && <Home className={cls} />}
        {cmd.customIcon === 'theme' && (resolvedDark ? <Sun className={cls} /> : <Moon className={cls} />)}
        {cmd.customIcon === 'backup' && <Archive className={cls} />}
        {cmd.customIcon === 'settings' && <Settings className={cls} />}
        {cmd.customIcon === 'diagnostics' && <Activity className={cls} />}
        {cmd.customIcon === 'accent' && <Palette className={cls} />}
      </div>
    );
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Palette de commandes Skouar"
      onClick={() => setCommandOpen(false)}
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-start justify-center p-4 pt-[12vh]"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setCommandOpen(false);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex((prev) =>
              filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0,
            );
          } else if (e.key === 'Enter') {
            e.preventDefault();
            execute(filtered[selectedIndex]);
          }
        }}
        className="max-w-xl w-full rounded-xl border border-[var(--sk-border)] bg-[var(--sk-surface)] shadow-xl overflow-hidden"
      >
        <div className="flex items-center gap-3 px-4 h-13 border-b border-[var(--sk-border)]">
          <Search className="w-4 h-4 text-[var(--sk-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              activeAppId
                ? `Chercher dans ${getAppById(activeAppId).name}, changer d’app ou lancer une action…`
                : 'Ouvrir une application, reprendre un élément ou lancer une action…'
            }
            className="flex-1 bg-transparent text-sm text-[var(--sk-ink)] placeholder:text-[var(--sk-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setCommandOpen(false)}
            aria-label="Fermer la palette"
            className="w-7 h-7 rounded-md flex items-center justify-center text-[var(--sk-muted)] hover:bg-[var(--sk-surface-muted)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--sk-muted)]">
              Aucun résultat pour « {query} ».
            </div>
          ) : (
            filtered.map((cmd, idx) => {
              const active = idx === selectedIndex;
              const prevGroup = idx > 0 ? filtered[idx - 1].group : null;
              return (
                <div key={cmd.id}>
                  {cmd.group !== prevGroup && (
                    <p className="px-2.5 pt-2 pb-1 text-[11px] font-semibold text-[var(--sk-muted)]">
                      {cmd.group}
                    </p>
                  )}
                  <button
                    type="button"
                    onMouseEnter={() => setSelectedIndex(idx)}
                    onClick={() => execute(cmd)}
                    className={`w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-lg text-left transition-colors cursor-pointer ${
                      active
                        ? 'bg-[var(--sk-surface-muted)] text-[var(--sk-ink)]'
                        : 'text-[var(--sk-ink)] hover:bg-[var(--sk-surface-muted)]/60'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {renderLeadingIcon(cmd)}
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{cmd.label}</p>
                        {cmd.subtitle && (
                          <p className="text-xs text-[var(--sk-muted)] truncate">{cmd.subtitle}</p>
                        )}
                      </div>
                    </div>
                    {active && <ArrowRight className="w-3.5 h-3.5 text-[var(--sk-muted)] shrink-0" />}
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2.5 border-t border-[var(--sk-border)] bg-[var(--sk-bg)]/60 flex items-center justify-between text-[11px] text-[var(--sk-muted)] font-mono-tabular">
          <span>↑↓ naviguer · Entrée ouvrir · Échap fermer</span>
          <span>Ctrl+K partout</span>
        </div>
      </div>
    </div>
  );
}
