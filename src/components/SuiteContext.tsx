import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { getAppInbox, getTotalInboxCount, sendToAppInbox, subscribeExchangeBus } from '../core/bus';
import { getAppById } from '../core/registry';
import {
  DEFAULT_SETTINGS,
  getRecentItems,
  loadSettings,
  pushRecentItem,
  removeRecentItem,
  requestPersistentStorage,
  saveSettings,
} from '../core/storage';
import type { AppId, ExchangeItem, RecentItem, SkouarSettings } from '../core/types';

export interface ToastMessage {
  id: string;
  tone: 'info' | 'success' | 'error';
  text: string;
}

export type SettingsTab = 'general' | 'backups' | 'diagnostics';
export type LegalTab = 'about' | 'privacy' | 'terms' | 'legal';

interface SuiteContextValue {
  ready: boolean;
  storageError: string | null;
  storageRevision: number;
  settings: SkouarSettings;
  resolvedDark: boolean;
  activeAppId: AppId | null;
  activeSectionId: string | null;
  recents: RecentItem[];
  totalInboxCount: number;
  getInboxForApp: (appId: AppId) => ExchangeItem[];
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  settingsOpen: boolean;
  settingsTab: SettingsTab;
  openSettings: (tab?: SettingsTab) => void;
  closeSettings: () => void;
  backupModalScope: 'suite' | AppId | null;
  openBackupModal: (scope: 'suite' | AppId) => void;
  closeBackupModal: () => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  legalOpen: boolean;
  legalTab: LegalTab;
  openLegal: (tab?: LegalTab) => void;
  closeLegal: () => void;
  openApp: (
    appId: AppId,
    sectionId?: string,
    launchMeta?: Record<string, string | number>,
  ) => void;
  pendingLaunchMeta: Record<string, string | number> | null;
  clearPendingLaunchMeta: () => void;
  goHome: () => void;
  setActiveSectionId: (sectionId: string) => void;
  updateSettings: (patch: Partial<SkouarSettings>) => Promise<void>;
  reloadFromStorage: () => Promise<void>;
  recordRecent: (item: Omit<RecentItem, 'openedAt'>) => Promise<void>;
  dismissRecent: (id: string) => Promise<void>;
  routeFileToApp: (file: File, targetAppId: AppId, source?: AppId | 'launcher') => void;
  notify: (text: string, tone?: ToastMessage['tone']) => void;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
}

const SuiteContext = createContext<SuiteContextValue | null>(null);

function resolveSystemDark(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function SuiteProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [storageRevision, setStorageRevision] = useState(0);
  const [settings, setSettings] = useState<SkouarSettings>(DEFAULT_SETTINGS);
  const [systemDark, setSystemDark] = useState<boolean>(resolveSystemDark);
  const [activeAppId, setActiveAppId] = useState<AppId | null>(null);
  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [pendingLaunchMeta, setPendingLaunchMeta] = useState<Record<string, string | number> | null>(
    null,
  );
  const [recents, setRecents] = useState<RecentItem[]>([]);
  const [busVersion, setBusVersion] = useState(0);

  const [commandOpen, setCommandOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTab>('general');
  const [backupModalScope, setBackupModalScope] = useState<'suite' | AppId | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab>('about');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, tone: ToastMessage['tone'] = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tone, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const reloadFromStorage = useCallback(async () => {
    try {
      const [loadedSettings, loadedRecents] = await Promise.all([
        loadSettings(),
        getRecentItems(6),
      ]);
      setSettings(loadedSettings);
      setRecents(loadedRecents);
      setStorageError(null);
      setStorageRevision((prev) => prev + 1);
    } catch (err) {
      setStorageError(
        err instanceof Error
          ? err.message
          : 'Erreur de lecture du stockage local. Vos données existantes n’ont pas été modifiées.',
      );
    } finally {
      setReady(true);
    }
  }, []);

  useEffect(() => {
    void reloadFromStorage();
    void requestPersistentStorage();
  }, [reloadFromStorage]);

  useEffect(() => {
    return subscribeExchangeBus(() => setBusVersion((v) => v + 1));
  }, []);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => setSystemDark(mq.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedDark = useMemo(() => {
    if (settings.theme === 'dark') return true;
    if (settings.theme === 'light') return false;
    return systemDark;
  }, [settings.theme, systemDark]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', resolvedDark);
    root.setAttribute('data-accent', settings.accent);
  }, [resolvedDark, settings.accent]);

  // Global Ctrl+K / Cmd+K shortcut everywhere
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const updateSettings = useCallback(
    async (patch: Partial<SkouarSettings>) => {
      let nextSettings: SkouarSettings | null = null;
      setSettings((prev) => {
        nextSettings = { ...prev, ...patch };
        return nextSettings;
      });
      if (nextSettings) {
        try {
          await saveSettings(nextSettings);
        } catch {
          notify('Impossible d’enregistrer ce réglage localement.', 'error');
        }
      }
    },
    [notify],
  );

  const openApp = useCallback(
    (appId: AppId, sectionId?: string, launchMeta?: Record<string, string | number>) => {
      const manifest = getAppById(appId);
      setPendingLaunchMeta(launchMeta ?? null);
      setActiveAppId(appId);
      setActiveSectionId(sectionId ?? manifest.sidebarSections[0]?.id ?? null);
    },
    [],
  );

  const clearPendingLaunchMeta = useCallback(() => {
    setPendingLaunchMeta(null);
  }, []);

  const goHome = useCallback(() => {
    setPendingLaunchMeta(null);
    setActiveAppId(null);
    setActiveSectionId(null);
  }, []);

  const openSettings = useCallback((tab: SettingsTab = 'general') => {
    setSettingsTab(tab);
    setSettingsOpen(true);
  }, []);

  const closeSettings = useCallback(() => {
    setSettingsOpen(false);
  }, []);

  const openBackupModal = useCallback((scope: 'suite' | AppId) => {
    setBackupModalScope(scope);
  }, []);

  const closeBackupModal = useCallback(() => {
    setBackupModalScope(null);
  }, []);

  const openLegal = useCallback((tab: LegalTab = 'about') => {
    setLegalTab(tab);
    setLegalOpen(true);
  }, []);

  const closeLegal = useCallback(() => {
    setLegalOpen(false);
  }, []);

  const recordRecent = useCallback(async (item: Omit<RecentItem, 'openedAt'>) => {
    try {
      await pushRecentItem(item);
      setRecents(await getRecentItems(6));
    } catch {
      // Non-critical recent update failure
    }
  }, []);

  const dismissRecent = useCallback(async (id: string) => {
    try {
      await removeRecentItem(id);
      setRecents(await getRecentItems(6));
    } catch {
      // Ignore
    }
  }, []);

  const routeFileToApp = useCallback(
    (file: File, targetAppId: AppId, source: AppId | 'launcher' = 'launcher') => {
      sendToAppInbox({
        sourceAppId: source,
        targetAppId,
        file,
        name: file.name,
      });
      const target = getAppById(targetAppId);
      openApp(targetAppId);
      notify(`« ${file.name} » envoyé dans la boîte de réception de ${target.name}.`, 'success');
    },
    [notify, openApp],
  );

  const totalInboxCount = useMemo(() => {
    void busVersion;
    return getTotalInboxCount();
  }, [busVersion]);

  const getInboxForApp = useCallback(
    (appId: AppId) => {
      void busVersion;
      return getAppInbox(appId);
    },
    [busVersion],
  );

  const value: SuiteContextValue = {
    ready,
    storageError,
    storageRevision,
    settings,
    resolvedDark,
    activeAppId,
    activeSectionId,
    recents,
    totalInboxCount,
    getInboxForApp,
    commandOpen,
    setCommandOpen,
    settingsOpen,
    settingsTab,
    openSettings,
    closeSettings,
    backupModalScope,
    openBackupModal,
    closeBackupModal,
    helpOpen,
    setHelpOpen,
    legalOpen,
    legalTab,
    openLegal,
    closeLegal,
    openApp,
    pendingLaunchMeta,
    clearPendingLaunchMeta,
    goHome,
    setActiveSectionId,
    updateSettings,
    reloadFromStorage,
    recordRecent,
    dismissRecent,
    routeFileToApp,
    notify,
    toasts,
    dismissToast,
  };

  return <SuiteContext.Provider value={value}>{children}</SuiteContext.Provider>;
}

export function useSuite(): SuiteContextValue {
  const ctx = useContext(SuiteContext);
  if (!ctx) {
    throw new Error('useSuite doit être utilisé dans un SuiteProvider.');
  }
  return ctx;
}
